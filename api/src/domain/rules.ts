import { addWorkingDays, workingDaysBetween } from './dates';
import {
  OrderFlag,
  OrderRecord,
  ServiceType,
  Stage,
  UrgencyStatus,
  WorkflowStage,
} from './types';

export const SERVICE_TARGET_DAYS: Record<ServiceType, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
};

export const STAGE_ORDER: readonly WorkflowStage[] = [
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
];

export const SERVICE_LABELS: Record<ServiceType, string> = {
  POLICE_CERT: 'Police clearance certificate',
  APOSTILLE: 'Apostille legalization',
  FINGERPRINT: 'Fingerprinting service',
};

export const CUSTOMER_STAGE_LABELS: Record<Stage, string> = {
  RECEIVED: 'We have received your order and it is queued for review.',
  DOCS_CHECKED: 'Your documents have been checked and are being prepared for submission.',
  SUBMITTED: 'Your application has been submitted to the authority and we are waiting for processing.',
  ISSUED: 'Your document has been issued and is being prepared for delivery.',
  DELIVERED: 'Your document has been delivered.',
  ON_HOLD: 'Your order is currently paused.',
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getDueDate(service: ServiceType, receivedOn: string): string {
  const targetDays = SERVICE_TARGET_DAYS[service];
  return addWorkingDays(receivedOn, targetDays);
}

/**
 * LATE: not delivered and dueDate < today. (Hold does NOT pause the due date.)
 * AT_RISK: not delivered and dueDate is today or within the next 2 working days.
 * DELIVERED: no urgency flag.
 */
export function getUrgencyStatus(
  stage: Stage,
  dueDate: string,
  today: string,
): UrgencyStatus {
  if (stage === 'DELIVERED') {
    return 'DELIVERED';
  }
  if (dueDate < today) {
    return 'LATE';
  }
  const daysUntilDue = workingDaysBetween(today, dueDate);
  if (daysUntilDue >= 0 && daysUntilDue <= 2) {
    return 'AT_RISK';
  }
  return 'ON_TRACK';
}

export function getNextStage(stage: Stage): WorkflowStage | null {
  if (stage === 'ON_HOLD' || stage === 'DELIVERED') {
    return null;
  }
  const idx = STAGE_ORDER.indexOf(stage);
  if (idx === -1 || idx === STAGE_ORDER.length - 1) {
    return null;
  }
  return STAGE_ORDER[idx + 1];
}

export type RuleResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

export function validateAdvance(stage: Stage): RuleResult<WorkflowStage> {
  if (stage === 'ON_HOLD') {
    return {
      ok: false,
      message: 'Cannot advance an order while it is on hold. Unhold it first.',
    };
  }
  if (stage === 'DELIVERED') {
    return {
      ok: false,
      message: 'Cannot advance an order that is already delivered.',
    };
  }
  const next = getNextStage(stage);
  if (!next) {
    return { ok: false, message: `No next stage available from ${stage}.` };
  }
  return { ok: true, value: next };
}

export function validateHold(
  stage: Stage,
  reason: string | undefined | null,
): RuleResult<{ heldFrom: WorkflowStage; reason: string }> {
  if (stage === 'DELIVERED') {
    return {
      ok: false,
      message: 'Cannot put a delivered order on hold.',
    };
  }
  if (stage === 'ON_HOLD') {
    return {
      ok: false,
      message: 'Order is already on hold.',
    };
  }
  const trimmed = (reason ?? '').trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      message: 'A non-blank hold reason is required.',
    };
  }
  return { ok: true, value: { heldFrom: stage, reason: trimmed } };
}

export function validateUnhold(
  stage: Stage,
  heldFrom: WorkflowStage | null,
): RuleResult<WorkflowStage> {
  if (stage !== 'ON_HOLD') {
    return {
      ok: false,
      message: 'Only orders currently on hold can be unheld.',
    };
  }
  if (!heldFrom || heldFrom === 'DELIVERED') {
    return {
      ok: false,
      message: 'Order has no valid stage to return to.',
    };
  }
  return { ok: true, value: heldFrom };
}

export function getRemainingStagesCount(
  stage: Stage,
  heldFrom: WorkflowStage | null,
): number {
  const effectiveStage = stage === 'ON_HOLD' ? heldFrom : stage;
  if (!effectiveStage) {
    return 0;
  }
  const idx = STAGE_ORDER.indexOf(effectiveStage);
  if (idx === -1) {
    return 0;
  }
  return STAGE_ORDER.length - 1 - idx;
}

export function findDuplicateReferences(
  orders: ReadonlyArray<
    Pick<
      OrderRecord,
      'reference' | 'customerName' | 'email' | 'service' | 'receivedOn' | 'neededBy'
    >
  >,
): Set<string> {
  const groups = new Map<string, string[]>();

  for (const order of orders) {
    const key = [
      order.customerName.trim().toLowerCase(),
      normalizeEmail(order.email),
      order.service,
      order.receivedOn,
      order.neededBy ?? '',
    ].join('|');

    const refs = groups.get(key) ?? [];
    refs.push(order.reference);
    groups.set(key, refs);
  }

  const duplicates = new Set<string>();
  for (const refs of groups.values()) {
    if (refs.length > 1) {
      for (const ref of refs) {
        duplicates.add(ref);
      }
    }
  }
  return duplicates;
}

export function computeOrderFlags(
  order: Pick<OrderRecord, 'reference' | 'stage' | 'holdReason' | 'neededBy'>,
  dueDate: string,
  duplicateReferences: Set<string>,
): OrderFlag[] {
  const flags: OrderFlag[] = [];

  if (
    order.stage === 'ON_HOLD' &&
    (!order.holdReason || order.holdReason.trim().length === 0)
  ) {
    flags.push('reason missing');
  }

  if (duplicateReferences.has(order.reference)) {
    flags.push('possible duplicate');
  }

  if (
    order.stage !== 'DELIVERED' &&
    order.neededBy !== null &&
    order.neededBy < dueDate
  ) {
    flags.push('needed before due date');
  }

  return flags;
}
