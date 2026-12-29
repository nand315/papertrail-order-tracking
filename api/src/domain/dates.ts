const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export function isValidDateString(value: string): boolean {
  if (!DATE_RE.test(value)) {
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

export function parseUtcDate(value: string): Date {
  if (!isValidDateString(value)) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${value}"`);
  }
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isWorkingDayUtc(date: Date): boolean {
  const dayOfWeek = date.getUTCDay();
  return dayOfWeek !== 0 && dayOfWeek !== 6;
}

export function isWorkingDay(value: string): boolean {
  return isWorkingDayUtc(parseUtcDate(value));
}

/**
 * Adds `workingDays` (Mon-Fri, UTC, ignoring holidays) strictly after `startDate`.
 * Day 1 is the first working day after `startDate`.
 * If `startDate` is Saturday, day 1 is Monday.
 */
export function addWorkingDays(startDate: string, workingDays: number): string {
  if (!Number.isInteger(workingDays) || workingDays < 0) {
    throw new Error(`workingDays must be a non-negative integer, got ${workingDays}`);
  }

  let current = parseUtcDate(startDate);
  let remaining = workingDays;

  while (remaining > 0) {
    current = new Date(current.getTime() + MS_PER_DAY);
    if (isWorkingDayUtc(current)) {
      remaining -= 1;
    }
  }

  return formatUtcDate(current);
}

/**
 * Signed count of working days (Mon-Fri) between `fromDate` and `toDate`.
 * - 0 when equal
 * - positive when `toDate` is after `fromDate` (counts working days strictly after `fromDate` through `toDate`)
 * - negative when `toDate` is before `fromDate`
 */
export function workingDaysBetween(fromDate: string, toDate: string): number {
  const from = parseUtcDate(fromDate);
  const to = parseUtcDate(toDate);

  if (from.getTime() === to.getTime()) {
    return 0;
  }

  const sign = to.getTime() > from.getTime() ? 1 : -1;
  let current = sign > 0 ? from : to;
  const end = sign > 0 ? to : from;
  let count = 0;

  while (current.getTime() < end.getTime()) {
    current = new Date(current.getTime() + MS_PER_DAY);
    if (isWorkingDayUtc(current)) {
      count += 1;
    }
  }

  return sign * count;
}
