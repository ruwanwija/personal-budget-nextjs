import {
  MealMatrixMap,
  MealMode,
  MealSlot,
  WeeklyMealOverride,
  WeeklyModeAssignment,
} from '@/domain/types';

export const MEAL_SLOTS: { key: MealSlot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
];

export const SHORT_DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const FULL_DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export function mealCellKey(dayOfWeek: number, slot: MealSlot): string {
  return `${dayOfWeek}:${slot}`;
}

/** Blank/skipped (null/undefined) meal slots safely evaluate to 0 without null errors. */
export function slotAmountOrZero(amount: number | null | undefined): number {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 0;
  }
  if (amount < 0) {
    throw new Error(`Meal amount cannot be negative (received ${amount})`);
  }
  return amount;
}

export function effectiveCellAmount(
  templateAmount: number | null | undefined,
  override?: WeeklyMealOverride
): number | null {
  if (override) {
    return override.isSkipped ? null : override.amount;
  }
  return templateAmount ?? null;
}

export function computeTemplateWeeklyTotal(matrix: MealMatrixMap): number {
  let total = 0;
  for (let day = 1; day <= 7; day++) {
    for (const { key } of MEAL_SLOTS) {
      total += slotAmountOrZero(matrix[mealCellKey(day, key)]);
    }
  }
  return total;
}

export function computeDayTotal(
  matrix: MealMatrixMap,
  dayOfWeek: number
): number {
  let total = 0;
  for (const { key } of MEAL_SLOTS) {
    total += slotAmountOrZero(matrix[mealCellKey(dayOfWeek, key)]);
  }
  return total;
}

export function computeSlotWeeklyTotal(
  matrix: MealMatrixMap,
  slot: MealSlot
): number {
  let total = 0;
  for (let day = 1; day <= 7; day++) {
    total += slotAmountOrZero(matrix[mealCellKey(day, slot)]);
  }
  return total;
}

export interface ComputedWeekMealSummary {
  assignmentId: string;
  weekIndex: number;
  modeId: string;
  modeName: string;
  effectiveMatrix: MealMatrixMap;
  overrideKeys: Set<string>;
  computedTotal: number;
  effectiveTotal: number;
}

export function computeWeekWithOverrides(
  assignment: WeeklyModeAssignment,
  mode: MealMode | undefined
): ComputedWeekMealSummary {
  const baseMatrix = mode?.matrix ?? {};
  const effectiveMatrix: MealMatrixMap = {};
  let sum = 0;

  for (let day = 1; day <= 7; day++) {
    for (const { key } of MEAL_SLOTS) {
      const cellKey = mealCellKey(day, key);
      const val = effectiveCellAmount(
        baseMatrix[cellKey],
        assignment.overrides[cellKey]
      );
      effectiveMatrix[cellKey] = val;
      sum += slotAmountOrZero(val);
    }
  }

  const effectiveTotal =
    assignment.overrideTotal !== null && assignment.overrideTotal !== undefined
      ? slotAmountOrZero(assignment.overrideTotal)
      : sum;

  return {
    assignmentId: assignment.id,
    weekIndex: assignment.weekIndex,
    modeId: assignment.modeId,
    modeName: mode?.name ?? 'Mode',
    effectiveMatrix,
    overrideKeys: new Set(Object.keys(assignment.overrides)),
    computedTotal: sum,
    effectiveTotal,
  };
}

export function computeCycleFoodTotal(
  assignments: WeeklyModeAssignment[],
  modes: MealMode[]
): {
  weeks: ComputedWeekMealSummary[];
  monthlyTotal: number;
} {
  const modeMap = new Map(modes.map((m) => [m.id, m]));
  const weeks = [...assignments]
    .sort((a, b) => a.weekIndex - b.weekIndex)
    .map((a) => computeWeekWithOverrides(a, modeMap.get(a.modeId)));

  const monthlyTotal = weeks.reduce((sum, w) => sum + w.effectiveTotal, 0);
  return { weeks, monthlyTotal };
}
