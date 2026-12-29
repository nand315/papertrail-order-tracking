import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { parseAndValidateOrders, seedDatabase } from '../prisma/seed';
import { AppModule } from '../src/app.module';

describe('PaperTrail API & seed integration tests', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let tempDir: string;
  let dbPath: string;
  let dbUrl: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'papertrail-test-'));
    dbPath = path.join(tempDir, 'test.db');
    dbUrl = `file:${dbPath}`;
    process.env.DATABASE_URL = dbUrl;

    const apiDir = path.resolve(__dirname, '..');
    const rootDir = path.resolve(apiDir, '..');
    const prismaBin = path.resolve(
      rootDir,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'prisma.cmd' : 'prisma',
    );

    execFileSync(prismaBin, ['db', 'push', '--skip-generate', '--accept-data-loss'], {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'pipe',
      shell: process.platform === 'win32',
    });

    prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    await prisma.$connect();

    // Seed twice to verify idempotency.
    const first = await seedDatabase(prisma);
    const second = await seedDatabase(prisma);
    expect(first.created).toBe(12);
    expect(second.created).toBe(0);
    expect(second.skipped).toBe(12);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  test('seed validator fails loudly on invalid data', () => {
    expect(() =>
      parseAndValidateOrders([
        {
          reference: 'PT-BAD',
          customerName: 'Bad',
          email: 'bad@example.com',
          service: 'UNKNOWN_SERVICE',
          receivedOn: '2027-01-01',
          stage: 'RECEIVED',
          stageSince: '2027-01-01',
          neededBy: null,
          heldFrom: null,
          holdReason: null,
        },
      ]),
    ).toThrow(/invalid service/i);
  });

  test('rejects skipping a stage (extra toStage field rejected by API validation)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/orders/PT-1003/advance')
      .send({
        actorName: 'Sam',
        expectedVersion: 1,
        toStage: 'DELIVERED',
      });

    expect(res.status).toBe(400);
  });

  test('rejects holding a delivered order', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/orders/PT-1005/hold')
      .send({
        actorName: 'Sam',
        expectedVersion: 1,
        reason: 'Missing form',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/delivered/i);
  });

  test('rejects blank hold reason', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/orders/PT-1003/hold')
      .send({
        actorName: 'Sam',
        expectedVersion: 1,
        reason: '   ',
      });

    expect(res.status).toBe(400);
  });

  test('returns 409 on stale version and writes history row atomically on valid advance', async () => {
    const first = await request(app.getHttpServer())
      .post('/api/orders/PT-1003/advance')
      .send({ actorName: 'Sam', expectedVersion: 1 });

    expect(first.status).toBe(200);
    expect(first.body.order.stage).toBe('DOCS_CHECKED');
    expect(first.body.order.version).toBe(2);
    expect(first.body.history).toHaveLength(1);
    expect(first.body.history[0].actorName).toBe('Sam');
    expect(first.body.history[0].action).toBe('ADVANCE');
    expect(first.body.history[0].fromStage).toBe('RECEIVED');
    expect(first.body.history[0].toStage).toBe('DOCS_CHECKED');

    // Duplicate click with stale version 1 must fail with 409
    const stale = await request(app.getHttpServer())
      .post('/api/orders/PT-1003/advance')
      .send({ actorName: 'Sam', expectedVersion: 1 });

    expect(stale.status).toBe(409);

    const detail = await request(app.getHttpServer()).get('/api/orders/PT-1003');
    expect(detail.body.history).toHaveLength(1);
  });

  test('prevents advancing while held and unhold returns to heldFrom stage', async () => {
    const blockedAdvance = await request(app.getHttpServer())
      .post('/api/orders/PT-1009/advance')
      .send({ actorName: 'Alex', expectedVersion: 1 });
    expect(blockedAdvance.status).toBe(400);

    const blockedRehold = await request(app.getHttpServer())
      .post('/api/orders/PT-1009/hold')
      .send({ actorName: 'Alex', expectedVersion: 1, reason: 'Again' });
    expect(blockedRehold.status).toBe(400);

    const unheld = await request(app.getHttpServer())
      .post('/api/orders/PT-1009/unhold')
      .send({ actorName: 'Alex', expectedVersion: 1 });

    expect(unheld.status).toBe(200);
    expect(unheld.body.order.stage).toBe('DOCS_CHECKED');
    expect(unheld.body.order.heldFrom).toBeNull();
    expect(unheld.body.order.holdReason).toBeNull();
    expect(unheld.body.history[0].toStage).toBe('DOCS_CHECKED');
  });

  test('customer status trims/lowercases email, gives identical errors, and hides private fields', async () => {
    const ok = await request(app.getHttpServer())
      .post('/api/customer/status')
      .send({ reference: 'pt-1003', email: '  Mei.Tanaka@Example.com  ' });

    expect(ok.status).toBe(200);
    expect(Object.keys(ok.body).sort()).toEqual([
      'estimatedDueDate',
      'isDelayed',
      'isDelivered',
      'isPaused',
      'reference',
      'serviceLabel',
      'stageLabel',
      'statusMessage',
    ]);

    // Check held order does NOT expose holdReason or staff names or history or flags
    const held = await request(app.getHttpServer())
      .post('/api/customer/status')
      .send({ reference: 'PT-1004', email: 'lucas.pereira@example.com' });

    expect(held.status).toBe(200);
    expect(held.body.isPaused).toBe(true);
    expect(held.body.estimatedDueDate).toBeNull();
    expect(JSON.stringify(held.body)).not.toMatch(/Passport scan unreadable/i);
    expect(held.body.holdReason).toBeUndefined();
    expect(held.body.history).toBeUndefined();
    expect(held.body.flags).toBeUndefined();

    // Check overdue order does NOT show old date
    const late = await request(app.getHttpServer())
      .post('/api/customer/status')
      .send({ reference: 'PT-1001', email: 'asha.menon@example.com' });
    expect(late.status).toBe(200);
    expect(late.body.isDelayed).toBe(true);
    expect(late.body.estimatedDueDate).toBeNull();
    expect(late.body.statusMessage).toMatch(/longer than expected/i);

    // Identical error for wrong email and unknown reference
    const wrongEmail = await request(app.getHttpServer())
      .post('/api/customer/status')
      .send({ reference: 'PT-1001', email: 'wrong@example.com' });
    const unknownRef = await request(app.getHttpServer())
      .post('/api/customer/status')
      .send({ reference: 'PT-9999', email: 'wrong@example.com' });

    expect(wrongEmail.status).toBe(404);
    expect(unknownRef.status).toBe(404);
    expect(wrongEmail.body.message).toBe(unknownRef.body.message);
  });
});
