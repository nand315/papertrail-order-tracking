import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order, OrderHistory } from '@prisma/client';
import { TODAY } from '../config';
import { workingDaysBetween } from '../domain/dates';
import { rankTodaysTen } from '../domain/priority';
import {
  CUSTOMER_STAGE_LABELS,
  SERVICE_LABELS,
  computeOrderFlags,
  findDuplicateReferences,
  getDueDate,
  getNextStage,
  getUrgencyStatus,
  normalizeEmail,
  validateAdvance,
  validateHold,
  validateUnhold,
} from '../domain/rules';
import {
  OrderFlag,
  OrderRecord,
  PriorityItem,
  ServiceType,
  Stage,
  UrgencyStatus,
  WorkflowStage,
} from '../domain/types';
import { PrismaService } from '../prisma/prisma.service';

export interface EnrichedOrder {
  id: number;
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: WorkflowStage | null;
  holdReason: string | null;
  version: number;
  dueDate: string;
  workingDaysToDue: number;
  urgency: UrgencyStatus;
  flags: OrderFlag[];
  nextStage: WorkflowStage | null;
}

export interface OrderDetailResponse {
  today: string;
  order: EnrichedOrder;
  history: Array<{
    id: number;
    actorName: string;
    action: string;
    fromStage: string;
    toStage: string;
    reason: string | null;
    timestamp: string;
  }>;
}

export interface CustomerStatusResponse {
  reference: string;
  serviceLabel: string;
  stageLabel: string;
  statusMessage: string;
  estimatedDueDate: string | null;
  isPaused: boolean;
  isDelivered: boolean;
  isDelayed: boolean;
}

const VALID_STAGE_FILTERS = new Set<string>([
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
  'ON_HOLD',
]);

const VALID_URGENCY_FILTERS = new Set<string>([
  'LATE',
  'AT_RISK',
  'ON_TRACK',
  'DELIVERED',
]);

function toOrderRecord(row: Order): OrderRecord {
  return {
    id: row.id,
    reference: row.reference,
    customerName: row.customerName,
    email: row.email,
    service: row.service as ServiceType,
    receivedOn: row.receivedOn,
    stage: row.stage as Stage,
    stageSince: row.stageSince,
    neededBy: row.neededBy,
    heldFrom: row.heldFrom as WorkflowStage | null,
    holdReason: row.holdReason,
    version: row.version,
  };
}

function enrichOrder(
  record: OrderRecord,
  duplicateRefs: Set<string>,
): EnrichedOrder {
  const dueDate = getDueDate(record.service, record.receivedOn);
  const urgency = getUrgencyStatus(record.stage, dueDate, TODAY);
  const flags = computeOrderFlags(record, dueDate, duplicateRefs);
  return {
    ...record,
    dueDate,
    workingDaysToDue: workingDaysBetween(TODAY, dueDate),
    urgency,
    flags,
    nextStage: getNextStage(record.stage),
  };
}

function formatHistory(rows: OrderHistory[]) {
  return rows.map((h) => ({
    id: h.id,
    actorName: h.actorName,
    action: h.action,
    fromStage: h.fromStage,
    toStage: h.toStage,
    reason: h.reason,
    timestamp: h.timestamp.toISOString(),
  }));
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async listOrders(filters?: {
    stage?: string;
    urgency?: string;
  }): Promise<{ today: string; orders: EnrichedOrder[] }> {
    const stageFilter = filters?.stage?.trim().toUpperCase();
    const urgencyFilter = filters?.urgency?.trim().toUpperCase();

    if (stageFilter && !VALID_STAGE_FILTERS.has(stageFilter)) {
      throw new BadRequestException(`Invalid stage filter: ${stageFilter}`);
    }
    if (urgencyFilter && !VALID_URGENCY_FILTERS.has(urgencyFilter)) {
      throw new BadRequestException(`Invalid urgency filter: ${urgencyFilter}`);
    }

    const rows = await this.prisma.order.findMany({
      orderBy: { reference: 'asc' },
    });
    const records = rows.map(toOrderRecord);
    const duplicateRefs = findDuplicateReferences(records);

    let orders = records.map((r) => enrichOrder(r, duplicateRefs));

    if (stageFilter) {
      orders = orders.filter((o) => o.stage === stageFilter);
    }
    if (urgencyFilter) {
      orders = orders.filter((o) => o.urgency === urgencyFilter);
    }

    return { today: TODAY, orders };
  }

  async getTodaysTen(): Promise<{
    today: string;
    totalOpen: number;
    items: PriorityItem[];
  }> {
    const rows = await this.prisma.order.findMany({
      orderBy: { reference: 'asc' },
    });
    const records = rows.map(toOrderRecord);
    const totalOpen = records.filter((r) => r.stage !== 'DELIVERED').length;
    const items = rankTodaysTen(records, TODAY, 10);
    return { today: TODAY, totalOpen, items };
  }

  async getOrderDetail(reference: string): Promise<OrderDetailResponse> {
    const normalizedRef = reference.trim().toUpperCase();
    const allRows = await this.prisma.order.findMany({
      orderBy: { reference: 'asc' },
    });
    const target = allRows.find((r) => r.reference === normalizedRef);
    if (!target) {
      throw new NotFoundException(`Order ${normalizedRef} not found.`);
    }

    const history = await this.prisma.orderHistory.findMany({
      where: { orderId: target.id },
      orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
    });

    const records = allRows.map(toOrderRecord);
    const duplicateRefs = findDuplicateReferences(records);
    const enriched = enrichOrder(toOrderRecord(target), duplicateRefs);

    return {
      today: TODAY,
      order: enriched,
      history: formatHistory(history),
    };
  }

  async advanceOrder(
    reference: string,
    actorName: string,
    expectedVersion: number,
  ): Promise<OrderDetailResponse> {
    const normalizedRef = reference.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { reference: normalizedRef },
      });
      if (!order) {
        throw new NotFoundException(`Order ${normalizedRef} not found.`);
      }
      if (order.version !== expectedVersion) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      const check = validateAdvance(order.stage as Stage);
      if (!check.ok) {
        throw new BadRequestException(check.message);
      }

      const updated = await tx.order.updateMany({
        where: { id: order.id, version: expectedVersion },
        data: {
          stage: check.value,
          stageSince: TODAY,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          actorName: actorName.trim(),
          action: 'ADVANCE',
          fromStage: order.stage,
          toStage: check.value,
          reason: null,
          timestamp: new Date(),
        },
      });
    });

    return this.getOrderDetail(normalizedRef);
  }

  async holdOrder(
    reference: string,
    actorName: string,
    expectedVersion: number,
    reason: string,
  ): Promise<OrderDetailResponse> {
    const normalizedRef = reference.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { reference: normalizedRef },
      });
      if (!order) {
        throw new NotFoundException(`Order ${normalizedRef} not found.`);
      }
      if (order.version !== expectedVersion) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      const check = validateHold(order.stage as Stage, reason);
      if (!check.ok) {
        throw new BadRequestException(check.message);
      }

      const updated = await tx.order.updateMany({
        where: { id: order.id, version: expectedVersion },
        data: {
          stage: 'ON_HOLD',
          heldFrom: check.value.heldFrom,
          holdReason: check.value.reason,
          stageSince: TODAY,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          actorName: actorName.trim(),
          action: 'HOLD',
          fromStage: order.stage,
          toStage: 'ON_HOLD',
          reason: check.value.reason,
          timestamp: new Date(),
        },
      });
    });

    return this.getOrderDetail(normalizedRef);
  }

  async unholdOrder(
    reference: string,
    actorName: string,
    expectedVersion: number,
  ): Promise<OrderDetailResponse> {
    const normalizedRef = reference.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { reference: normalizedRef },
      });
      if (!order) {
        throw new NotFoundException(`Order ${normalizedRef} not found.`);
      }
      if (order.version !== expectedVersion) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      const check = validateUnhold(
        order.stage as Stage,
        order.heldFrom as WorkflowStage | null,
      );
      if (!check.ok) {
        throw new BadRequestException(check.message);
      }

      const updated = await tx.order.updateMany({
        where: { id: order.id, version: expectedVersion },
        data: {
          stage: check.value,
          heldFrom: null,
          holdReason: null,
          stageSince: TODAY,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(
          'This order was updated by someone else. Please refresh and try again.',
        );
      }

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          actorName: actorName.trim(),
          action: 'UNHOLD',
          fromStage: 'ON_HOLD',
          toStage: check.value,
          reason: null,
          timestamp: new Date(),
        },
      });
    });

    return this.getOrderDetail(normalizedRef);
  }

  /**
   * Customer status lookup.
   * Returns a strict allowlist of fields only — never holdReason, staff names,
   * history, internal flags, heldFrom, email, customerName, version, or other orders.
   */
  async lookupCustomerStatus(
    reference: string,
    email: string,
  ): Promise<CustomerStatusResponse> {
    const normalizedRef = reference.trim().toUpperCase();
    const normalizedEmail = normalizeEmail(email);

    const order = await this.prisma.order.findUnique({
      where: { reference: normalizedRef },
    });

    // Identical error for unknown reference and mismatched email.
    if (!order || normalizeEmail(order.email) !== normalizedEmail) {
      throw new NotFoundException(
        'No order found matching that reference and email.',
      );
    }

    const stage = order.stage as Stage;
    const service = order.service as ServiceType;
    const dueDate = getDueDate(service, order.receivedOn);
    const urgency = getUrgencyStatus(stage, dueDate, TODAY);
    const isPaused = stage === 'ON_HOLD';
    const isDelivered = stage === 'DELIVERED';
    const isDelayed = urgency === 'LATE';

    let statusMessage: string;
    let estimatedDueDate: string | null = dueDate;

    if (isDelivered) {
      statusMessage = 'Your order is complete and has been delivered.';
      estimatedDueDate = null;
    } else if (isPaused) {
      statusMessage =
        'We have paused work on your order and will be in touch with you shortly. Please contact us if you need help.';
      estimatedDueDate = null;
    } else if (isDelayed) {
      statusMessage =
        'Your order is taking longer than expected. Our team is actively working on it and will update you soon.';
      estimatedDueDate = null;
    } else {
      statusMessage = CUSTOMER_STAGE_LABELS[stage];
    }

    return {
      reference: order.reference,
      serviceLabel: SERVICE_LABELS[service],
      stageLabel: CUSTOMER_STAGE_LABELS[stage],
      statusMessage,
      estimatedDueDate,
      isPaused,
      isDelivered,
      isDelayed,
    };
  }
}
