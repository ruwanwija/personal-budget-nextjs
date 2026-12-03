export interface CycleWindow {
  /** ISO YYYY-MM-DD */
  startDate: string;
  /** ISO YYYY-MM-DD */
  endDate: string;
  configuredStartDay: number;
  totalDays: number;
}

export interface CycleWeekSpan {
  weekIndex: number;
  startDate: string;
  endDate: string;
  dayCount: number;
}

export interface CycleProgressInfo {
  totalDays: number;
  currentDay: number;
  daysLeft: number;
  daysUntilStart: number;
  progressPercent: number;
  status: 'upcoming' | 'active' | 'completed';
}

export function validateStartDay(startDay: number): number {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    throw new RangeError(`startDay must be an integer in [1, 31], received ${startDay}`);
  }
  return startDay;
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function toIsoDate(year: number, month1To12: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month1To12).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoFromDate(date: Date): string {
  return toIsoDate(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
}

export function todayIsoLocal(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoFromDate(dt);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso).getTime();
  const b = parseIsoDate(endIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Clamps day to the last valid calendar day of (year, month1To12).
 * Example: day=31 in Feb 2026 -> 2026-02-28; Feb 2024 -> 2024-02-29.
 */
export function clampDateIso(
  year: number,
  month1To12: number,
  day: number
): string {
  const maxDay = daysInMonth(year, month1To12);
  const clamped = Math.min(Math.max(day, 1), maxDay);
  return toIsoDate(year, month1To12, clamped);
}

export function cycleForStartMonth(
  year: number,
  month1To12: number,
  startDay: number
): CycleWindow {
  validateStartDay(startDay);
  const startDate = clampDateIso(year, month1To12, startDay);
  const nextYear = month1To12 === 12 ? year + 1 : year;
  const nextMonth = month1To12 === 12 ? 1 : month1To12 + 1;
  const nextStart = clampDateIso(nextYear, nextMonth, startDay);
  const endDate = addDaysIso(nextStart, -1);
  return {
    startDate,
    endDate,
    configuredStartDay: startDay,
    totalDays: diffDaysIso(startDate, endDate) + 1,
  };
}

export function activeCycleForDate(
  referenceIso: string,
  startDay: number
): CycleWindow {
  validateStartDay(startDay);
  const ref = parseIsoDate(referenceIso);
  const year = ref.getUTCFullYear();
  const month = ref.getUTCMonth() + 1;
  const thisMonthStart = clampDateIso(year, month, startDay);

  if (referenceIso >= thisMonthStart) {
    return cycleForStartMonth(year, month, startDay);
  }
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return cycleForStartMonth(prevYear, prevMonth, startDay);
}

/**
 * Calculates the next contiguous cycle after previousCycle with zero gaps or overlaps.
 */
export function nextCycleAfter(
  previousCycle: { endDate: string; configuredStartDay: number },
  nextStartDay?: number
): CycleWindow {
  const effectiveStartDay = validateStartDay(
    nextStartDay ?? previousCycle.configuredStartDay
  );
  const nextStart = addDaysIso(previousCycle.endDate, 1);
  const nextDt = parseIsoDate(nextStart);
  const year = nextDt.getUTCFullYear();
  const month = nextDt.getUTCMonth() + 1;

  if (
    nextStartDay === undefined ||
    nextStartDay === previousCycle.configuredStartDay
  ) {
    return cycleForStartMonth(year, month, effectiveStartDay);
  }

  let candidateYear = year;
  let candidateMonth = month;
  let followingStart = clampDateIso(
    candidateYear,
    candidateMonth,
    effectiveStartDay
  );
  if (followingStart <= nextStart) {
    candidateYear = candidateMonth === 12 ? candidateYear + 1 : candidateYear;
    candidateMonth = candidateMonth === 12 ? 1 : candidateMonth + 1;
    followingStart = clampDateIso(
      candidateYear,
      candidateMonth,
      effectiveStartDay
    );
  }

  const endDate = addDaysIso(followingStart, -1);
  return {
    startDate: nextStart,
    endDate,
    configuredStartDay: effectiveStartDay,
    totalDays: diffDaysIso(nextStart, endDate) + 1,
  };
}

/**
 * Creates a fixed-length cycle starting on an exact salary date (default 30 days inclusive:
 * Day 1 = salaryDateIso, Day 30 = salaryDateIso + 29 days).
 */
export function cycleForSalaryDate(
  salaryDateIso: string,
  durationDays = 30
): CycleWindow {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(salaryDateIso)) {
    throw new Error(`Invalid ISO salary date: ${salaryDateIso}`);
  }
  if (!Number.isInteger(durationDays) || durationDays < 1) {
    throw new RangeError(`durationDays must be >= 1, received ${durationDays}`);
  }
  const dt = parseIsoDate(salaryDateIso);
  const configuredStartDay = dt.getUTCDate();
  const endDate = addDaysIso(salaryDateIso, durationDays - 1);
  return {
    startDate: salaryDateIso,
    endDate,
    configuredStartDay,
    totalDays: durationDays,
  };
}

/**
 * Computes day-by-day progress for a cycle window (e.g., Day 1 of 30 .. Day 30 of 30).
 */
export function computeCycleProgress(
  window: { startDate: string; endDate: string },
  todayIso: string
): CycleProgressInfo {
  const totalDays = Math.max(1, diffDaysIso(window.startDate, window.endDate) + 1);

  if (todayIso < window.startDate) {
    const daysUntilStart = diffDaysIso(todayIso, window.startDate);
    return {
      totalDays,
      currentDay: 0,
      daysLeft: totalDays,
      daysUntilStart,
      progressPercent: 0,
      status: 'upcoming',
    };
  }

  if (todayIso > window.endDate) {
    return {
      totalDays,
      currentDay: totalDays,
      daysLeft: 0,
      daysUntilStart: 0,
      progressPercent: 100,
      status: 'completed',
    };
  }

  const currentDay = diffDaysIso(window.startDate, todayIso) + 1;
  const daysLeft = Math.max(0, totalDays - currentDay);
  const progressPercent = Math.min(
    100,
    Math.max(0, (currentDay / totalDays) * 100)
  );

  return {
    totalDays,
    currentDay,
    daysLeft,
    daysUntilStart: 0,
    progressPercent,
    status: 'active',
  };
}

export function daysRemaining(
  window: { startDate: string; endDate: string },
  todayIso: string
): number {
  if (todayIso > window.endDate) return 0;
  if (todayIso < window.startDate) {
    return diffDaysIso(window.startDate, window.endDate) + 1;
  }
  return diffDaysIso(todayIso, window.endDate) + 1;
}

export function splitCycleIntoWeeks(window: {
  startDate: string;
  endDate: string;
}): CycleWeekSpan[] {
  const spans: CycleWeekSpan[] = [];
  let cursor = window.startDate;
  let weekIndex = 1;
  while (cursor <= window.endDate) {
    const tentativeEnd = addDaysIso(cursor, 6);
    const endDate =
      tentativeEnd > window.endDate ? window.endDate : tentativeEnd;
    spans.push({
      weekIndex,
      startDate: cursor,
      endDate,
      dayCount: diffDaysIso(cursor, endDate) + 1,
    });
    cursor = addDaysIso(endDate, 1);
    weekIndex += 1;
  }
  return spans;
}

export function formatPrettyDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatShortDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}
