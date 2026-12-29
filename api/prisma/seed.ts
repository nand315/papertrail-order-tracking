import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const VALID_SERVICES = new Set(['POLICE_CERT', 'APOSTILLE', 'FINGERPRINT']);
const WORKFLOW_STAGES = new Set([
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
]);
const VALID_STAGES = new Set([...WORKFLOW_STAGES, 'ON_HOLD']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SeedOrder {
  reference: string;
  customerName: string;
  email: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function parseAndValidateOrders(raw: unknown): SeedOrder[] {
  if (!Array.isArray(raw)) {
    throw new Error('orders.json must contain a JSON array.');
  }

  const seenRefs = new Set<string>();
  const validated: SeedOrder[] = [];

  raw.forEach((item, index) => {
    const label = `orders[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new Error(`${label} must be an object.`);
    }
    const row = item as Record<string, unknown>;

    if (!isNonBlankString(row.reference)) {
      throw new Error(`${label}.reference must be a non-blank string.`);
    }
    const reference = row.reference.trim();
    if (seenRefs.has(reference)) {
      throw new Error(`${label}.reference "${reference}" is duplicated in orders.json.`);
    }
    seenRefs.add(reference);

    if (!isNonBlankString(row.customerName)) {
      throw new Error(`${label} (${reference}): customerName is required.`);
    }
    if (!isNonBlankString(row.email)) {
      throw new Error(`${label} (${reference}): email is required.`);
    }
    const email = normalizeEmail(row.email);
    if (!email.includes('@')) {
      throw new Error(`${label} (${reference}): invalid email "${row.email}".`);
    }

    if (typeof row.service !== 'string' || !VALID_SERVICES.has(row.service)) {
      throw new Error(`${label} (${reference}): invalid service "${String(row.service)}".`);
    }
    if (typeof row.stage !== 'string' || !VALID_STAGES.has(row.stage)) {
      throw new Error(`${label} (${reference}): invalid stage "${String(row.stage)}".`);
    }
    if (!isValidIsoDate(row.receivedOn)) {
      throw new Error(`${label} (${reference}): invalid receivedOn date "${String(row.receivedOn)}".`);
    }
    if (!isValidIsoDate(row.stageSince)) {
      throw new Error(`${label} (${reference}): invalid stageSince date "${String(row.stageSince)}".`);
    }
    if (row.neededBy !== null && row.neededBy !== undefined && !isValidIsoDate(row.neededBy)) {
      throw new Error(`${label} (${reference}): invalid neededBy date "${String(row.neededBy)}".`);
    }

    const heldFrom = row.heldFrom ?? null;
    const holdReason = row.holdReason ?? null;

    if (row.stage === 'ON_HOLD') {
      if (
        typeof heldFrom !== 'string' ||
        !WORKFLOW_STAGES.has(heldFrom) ||
        heldFrom === 'DELIVERED'
      ) {
        throw new Error(
          `${label} (${reference}): ON_HOLD order must have valid heldFrom (not DELIVERED or ON_HOLD).`,
        );
      }
      // Missing holdReason is intentionally allowed (e.g. PT-1009). Do NOT invent one.
      if (holdReason !== null && typeof holdReason !== 'string') {
        throw new Error(`${label} (${reference}): holdReason must be a string or null.`);
      }
    } else {
      if (heldFrom !== null) {
        throw new Error(`${label} (${reference}): non-ON_HOLD order must have heldFrom = null.`);
      }
      if (holdReason !== null) {
        throw new Error(`${label} (${reference}): non-ON_HOLD order must have holdReason = null.`);
      }
    }

    validated.push({
      reference,
      customerName: row.customerName.trim(),
      email,
      service: row.service,
      receivedOn: row.receivedOn,
      stage: row.stage,
      stageSince: row.stageSince,
      neededBy: row.neededBy ?? null,
      heldFrom: heldFrom as string | null,
      holdReason: typeof holdReason === 'string' && holdReason.trim() === '' ? null : (holdReason as string | null),
    });
  });

  return validated;
}

export async function seedDatabase(
  prisma: PrismaClient,
  ordersFilePath?: string,
): Promise<{ total: number; created: number; skipped: number }> {
  const filePath =
    ordersFilePath ?? path.resolve(__dirname, '..', '..', 'orders.json');
  const rawText = fs.readFileSync(filePath, 'utf8');
  const parsed: unknown = JSON.parse(rawText);
  const orders = parseAndValidateOrders(parsed);

  let created = 0;
  let skipped = 0;

  for (const order of orders) {
    const existing = await prisma.order.findUnique({
      where: { reference: order.reference },
      select: { id: true },
    });

    if (existing) {
      skipped += 1;
      continue;
    }

    await prisma.order.upsert({
      where: { reference: order.reference },
      update: {},
      create: {
        reference: order.reference,
        customerName: order.customerName,
        email: order.email,
        service: order.service,
        receivedOn: order.receivedOn,
        stage: order.stage,
        stageSince: order.stageSince,
        neededBy: order.neededBy,
        heldFrom: order.heldFrom,
        holdReason: order.holdReason,
        version: 1,
      },
    });
    created += 1;
  }

  return { total: orders.length, created, skipped };
}

async function main(): Promise<void> {
  const defaultDbPath = path.resolve(__dirname, 'dev.db');
  const databaseUrl = process.env.DATABASE_URL ?? `file:${defaultDbPath}`;
  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });

  try {
    const customPath = process.argv[2];
    const result = await seedDatabase(prisma, customPath);
    console.log(
      `Seed complete: ${result.total} validated, ${result.created} created, ${result.skipped} already present.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
