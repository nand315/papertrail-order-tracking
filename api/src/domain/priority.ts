import { workingDaysBetween } from './dates';
import {
  getDueDate,
  getRemainingStagesCount,
  getUrgencyStatus,
} from './rules';
import { OrderRecord, PriorityItem } from './types';

function formatDayCount(days: number): string {
  const abs = Math.abs(days);
  return `${abs} working day${abs === 1 ? '' : 's'}`;
}

export function getEffectiveDeadline(
  dueDate: string,
  neededBy: string | null,
): string {
  if (neededBy !== null && neededBy < dueDate) {
    return neededBy;
  }
  return dueDate;
}

export function rankTodaysTen(
  orders: ReadonlyArray<OrderRecord>,
  today: string,
  limit = 10,
): PriorityItem[] {
  const candidates: PriorityItem[] = orders
    .filter((order) => order.stage !== 'DELIVERED')
    .map((order) => {
      const dueDate = getDueDate(order.service, order.receivedOn);
      const effectiveDeadline = getEffectiveDeadline(dueDate, order.neededBy);
      const workingDaysLeft = workingDaysBetween(today, effectiveDeadline);
      const stagesRemaining = getRemainingStagesCount(order.stage, order.heldFrom);
      const urgency = getUrgencyStatus(order.stage, dueDate, today);

      const usedNeededBy =
        order.neededBy !== null && order.neededBy < dueDate;
      const deadlineSource = usedNeededBy ? 'customer needed-by' : 'due date';

      let timingText: string;
      if (workingDaysLeft < 0) {
        timingText = `${formatDayCount(workingDaysLeft)} overdue (${deadlineSource} ${effectiveDeadline})`;
      } else if (workingDaysLeft === 0) {
        timingText = `due today (${deadlineSource} ${effectiveDeadline})`;
      } else {
        timingText = `${formatDayCount(workingDaysLeft)} left (${deadlineSource} ${effectiveDeadline})`;
      }

      let label: string | null = null;
      let reason: string;

      if (order.stage === 'ON_HOLD') {
        label = 'unblock customer';
        reason = `unblock customer — ${timingText}`;
      } else if (order.stage === 'SUBMITTED') {
        label = 'chase authority';
        reason = `chase authority — ${timingText}`;
      } else {
        reason = `${timingText}, ${stagesRemaining} stage${stagesRemaining === 1 ? '' : 's'} remaining`;
      }

      return {
        rank: 0,
        reference: order.reference,
        customerName: order.customerName,
        service: order.service,
        stage: order.stage,
        heldFrom: order.heldFrom,
        dueDate,
        neededBy: order.neededBy,
        effectiveDeadline,
        workingDaysLeft,
        stagesRemaining,
        receivedOn: order.receivedOn,
        urgency,
        label,
        reason,
      };
    });

  candidates.sort((a, b) => {
    if (a.workingDaysLeft !== b.workingDaysLeft) {
      return a.workingDaysLeft - b.workingDaysLeft;
    }
    if (a.stagesRemaining !== b.stagesRemaining) {
      return b.stagesRemaining - a.stagesRemaining;
    }
    if (a.receivedOn !== b.receivedOn) {
      return a.receivedOn.localeCompare(b.receivedOn);
    }
    return a.reference.localeCompare(b.reference);
  });

  return candidates.slice(0, limit).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}
