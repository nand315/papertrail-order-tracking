import * as fs from 'fs';
import * as path from 'path';
import { TODAY } from '../config';
import { addWorkingDays, workingDaysBetween } from './dates';
import { rankTodaysTen } from './priority';
import {
  computeOrderFlags,
  findDuplicateReferences,
  getDueDate,
  getUrgencyStatus,
} from './rules';
import { OrderRecord, ServiceType, Stage, UrgencyStatus, WorkflowStage } from './types';

function loadOrdersFixture(): OrderRecord[] {
  const filePath = path.resolve(__dirname, '..', '..', '..', 'orders.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Array<{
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
  }>;

  return raw.map((row, idx) => ({
    id: idx + 1,
    ...row,
    version: 1,
  }));
}

describe('working day calculations (UTC, Mon-Fri, ignore holidays)', () => {
  test('skips weekends and crosses New Year correctly', () => {
    // Received Thu 2026-12-31, APOSTILLE = 7 working days:
    // 1:Fri Jan 1, 2:Mon Jan 4, 3:Tue Jan 5, 4:Wed Jan 6, 5:Thu Jan 7, 6:Fri Jan 8, 7:Mon Jan 11
    expect(addWorkingDays('2026-12-31', 7)).toBe('2027-01-11');

    // Received Sat 2027-01-02 -> Day 1 is Mon 2027-01-04 (PT-1006)
    expect(addWorkingDays('2027-01-02', 1)).toBe('2027-01-04');
    expect(addWorkingDays('2027-01-02', 10)).toBe('2027-01-15');

    // Signed working day differences across weekend
    expect(workingDaysBetween('2027-01-11', '2027-01-11')).toBe(0);
    expect(workingDaysBetween('2027-01-11', '2027-01-13')).toBe(2);
    expect(workingDaysBetween('2027-01-11', '2027-01-08')).toBe(-1);
    expect(workingDaysBetween('2027-01-11', '2027-01-06')).toBe(-3);
  });
});

describe('expected results for all 12 orders on TODAY = 2027-01-11', () => {
  const orders = loadOrdersFixture();
  const byRef = new Map(orders.map((o) => [o.reference, o]));

  const expected: Array<{
    ref: string;
    dueDate: string;
    urgency: UrgencyStatus;
    onHold: boolean;
  }> = [
    { ref: 'PT-1001', dueDate: '2027-01-07', urgency: 'LATE', onHold: false },
    { ref: 'PT-1002', dueDate: '2027-01-11', urgency: 'AT_RISK', onHold: false },
    { ref: 'PT-1003', dueDate: '2027-01-12', urgency: 'AT_RISK', onHold: false },
    { ref: 'PT-1004', dueDate: '2027-01-18', urgency: 'ON_TRACK', onHold: true },
    { ref: 'PT-1005', dueDate: '2026-12-30', urgency: 'DELIVERED', onHold: false },
    { ref: 'PT-1006', dueDate: '2027-01-15', urgency: 'ON_TRACK', onHold: false },
    { ref: 'PT-1007', dueDate: '2027-01-13', urgency: 'AT_RISK', onHold: false },
    { ref: 'PT-1008', dueDate: '2027-01-13', urgency: 'AT_RISK', onHold: false },
    { ref: 'PT-1009', dueDate: '2027-01-06', urgency: 'LATE', onHold: true },
    { ref: 'PT-1010', dueDate: '2027-01-08', urgency: 'LATE', onHold: false },
    { ref: 'PT-1011', dueDate: '2027-01-22', urgency: 'ON_TRACK', onHold: false },
    { ref: 'PT-1012', dueDate: '2027-01-08', urgency: 'LATE', onHold: false },
  ];

  test.each(expected)(
    '$ref -> due $dueDate, urgency $urgency, onHold $onHold',
    ({ ref, dueDate, urgency, onHold }) => {
      const order = byRef.get(ref);
      expect(order).toBeDefined();

      const actualDue = getDueDate(order!.service, order!.receivedOn);
      const actualUrgency = getUrgencyStatus(order!.stage, actualDue, TODAY);

      expect(actualDue).toBe(dueDate);
      expect(actualUrgency).toBe(urgency);
      expect(order!.stage === 'ON_HOLD').toBe(onHold);
    },
  );

  test('flags duplicates, missing hold reason, and neededBy earlier than due date', () => {
    const dupRefs = findDuplicateReferences(orders);
    expect(Array.from(dupRefs).sort()).toEqual(['PT-1007', 'PT-1008']);

    const flagsFor = (ref: string) => {
      const order = byRef.get(ref)!;
      return computeOrderFlags(
        order,
        getDueDate(order.service, order.receivedOn),
        dupRefs,
      );
    };

    expect(flagsFor('PT-1007')).toEqual([
      'possible duplicate',
      'needed before due date',
    ]);
    expect(flagsFor('PT-1008')).toEqual([
      'possible duplicate',
      'needed before due date',
    ]);
    expect(flagsFor('PT-1009')).toEqual(['reason missing']);
    expect(flagsFor('PT-1011')).toEqual(['needed before due date']);
    expect(flagsFor('PT-1005')).toEqual([]);
  });
});

describe("Part 2: Today's 10 ranking", () => {
  test('excludes delivered orders, sorts by effective deadline, tie-breaks properly, and labels holds/submissions', () => {
    const orders = loadOrdersFixture();
    const ranked = rankTodaysTen(orders, TODAY, 10);

    expect(ranked).toHaveLength(10);
    expect(ranked.some((r) => r.reference === 'PT-1005')).toBe(false);

    // Most overdue first:
    // PT-1009: effective 2027-01-06 (-3 wd), ON_HOLD -> unblock customer
    // PT-1001: effective 2027-01-07 (-2 wd), SUBMITTED -> chase authority
    // PT-1012: effective 2027-01-08 (-1 wd), DOCS_CHECKED (3 stages left)
    // PT-1010: effective 2027-01-08 (-1 wd), ISSUED (1 stage left)
    expect(ranked.slice(0, 4).map((r) => r.reference)).toEqual([
      'PT-1009',
      'PT-1001',
      'PT-1012',
      'PT-1010',
    ]);
    expect(ranked[0].label).toBe('unblock customer');
    expect(ranked[1].label).toBe('chase authority');

    // PT-1002 (2027-01-11, 0 wd) precedes PT-1003 (2027-01-12, +1 wd, 4 stages, received 2027-01-07)
    // which precedes PT-1007 & PT-1008 (neededBy 2027-01-12, +1 wd, 4 stages, received 2027-01-08)
    expect(ranked.slice(4, 8).map((r) => r.reference)).toEqual([
      'PT-1002',
      'PT-1003',
      'PT-1007',
      'PT-1008',
    ]);

    // PT-1011 has neededBy 2027-01-14 (+3 wd) so it beats PT-1006 (due 2027-01-15, +4 wd)
    expect(ranked.slice(8, 10).map((r) => r.reference)).toEqual([
      'PT-1011',
      'PT-1006',
    ]);

    // PT-1004 (due 2027-01-18, +5 wd) is 11th open order so it does not make top 10.
    expect(ranked.some((r) => r.reference === 'PT-1004')).toBe(false);
  });
});
