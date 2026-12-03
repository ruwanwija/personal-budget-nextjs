import { describe, expect, it } from 'vitest';
import {
  activeCycleForDate,
  computeCycleProgress,
  cycleForSalaryDate,
  cycleForStartMonth,
  daysRemaining,
  nextCycleAfter,
  splitCycleIntoWeeks,
  validateStartDay,
} from '@/domain/cycleDateCalculator';
import {
  buildSubsectionHierarchy,
  computeAllocationGuardrail,
  computeVariance,
} from '@/domain/varianceCalculator';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import {
  computeCycleFoodTotal,
  computeDayTotal,
  computeSlotWeeklyTotal,
  computeTemplateWeeklyTotal,
  computeWeekWithOverrides,
  mealCellKey,
  slotAmountOrZero,
} from '@/domain/mealCalculator';
import { createGoHomeMatrix, createNotGoHomeMatrix } from '@/data/seedData';
import { MealMode, SubsectionItem, WeeklyModeAssignment } from '@/domain/types';

describe('CycleDateCalculator', () => {
  it('calculates custom start day window (25th -> 24th)', () => {
    const win = activeCycleForDate('2026-03-27', 25);
    expect(win.startDate).toBe('2026-03-25');
    expect(win.endDate).toBe('2026-04-24');

    const before = activeCycleForDate('2026-03-24', 25);
    expect(before.startDate).toBe('2026-02-25');
    expect(before.endDate).toBe('2026-03-24');
  });

  it('clamps day 31 across February (non-leap and leap) and April with zero gaps', () => {
    const jan = cycleForStartMonth(2026, 1, 31);
    expect(jan.startDate).toBe('2026-01-31');
    expect(jan.endDate).toBe('2026-02-27');

    const feb = nextCycleAfter(jan);
    expect(feb.startDate).toBe('2026-02-28');
    expect(feb.endDate).toBe('2026-03-30');

    const mar = nextCycleAfter(feb);
    expect(mar.startDate).toBe('2026-03-31');
    expect(mar.endDate).toBe('2026-04-29');

    const leap28 = activeCycleForDate('2024-02-28', 31);
    expect(leap28.startDate).toBe('2024-01-31');
    expect(leap28.endDate).toBe('2024-02-28');

    const leap29 = activeCycleForDate('2024-02-29', 31);
    expect(leap29.startDate).toBe('2024-02-29');
    expect(leap29.endDate).toBe('2024-03-30');
  });

  it('handles start day change policy and rejects invalid days', () => {
    const cur = cycleForStartMonth(2026, 3, 25);
    const next = nextCycleAfter(cur, 1);
    expect(next.startDate).toBe('2026-04-25');
    expect(next.endDate).toBe('2026-04-30');
    expect(daysRemaining(cur, '2026-04-24')).toBe(1);
    expect(daysRemaining(cur, '2026-04-25')).toBe(0);
    expect(splitCycleIntoWeeks(cur).length).toBe(5);
    expect(() => validateStartDay(0)).toThrow(RangeError);
    expect(() => validateStartDay(32)).toThrow(RangeError);
  });

  it('builds a 30-day cycle from an exact salary date and tracks day-by-day progress', () => {
    const win = cycleForSalaryDate('2026-12-03', 30);
    expect(win.startDate).toBe('2026-12-03');
    expect(win.endDate).toBe('2027-01-01');
    expect(win.totalDays).toBe(30);
    expect(win.configuredStartDay).toBe(3);

    // Before start date
    const before = computeCycleProgress(win, '2026-12-01');
    expect(before.status).toBe('upcoming');
    expect(before.currentDay).toBe(0);
    expect(before.daysUntilStart).toBe(2);
    expect(before.progressPercent).toBe(0);

    // Salary day itself = Day 1 of 30
    const day1 = computeCycleProgress(win, '2026-12-03');
    expect(day1.status).toBe('active');
    expect(day1.currentDay).toBe(1);
    expect(day1.daysLeft).toBe(29);
    expect(day1.progressPercent).toBeCloseTo(100 / 30, 4);

    // Midpoint = Day 15 of 30 (50%)
    const day15 = computeCycleProgress(win, '2026-12-17');
    expect(day15.currentDay).toBe(15);
    expect(day15.daysLeft).toBe(15);
    expect(day15.progressPercent).toBeCloseTo(50, 4);

    // Final day = Day 30 of 30 (100%)
    const day30 = computeCycleProgress(win, '2027-01-01');
    expect(day30.currentDay).toBe(30);
    expect(day30.daysLeft).toBe(0);
    expect(day30.progressPercent).toBe(100);

    // After end date
    const after = computeCycleProgress(win, '2027-01-05');
    expect(after.status).toBe('completed');
    expect(after.currentDay).toBe(30);
    expect(after.daysLeft).toBe(0);
  });
});

describe('VarianceCalculator', () => {
  it('computes variance, threshold alerts, and rejects negative inputs', () => {
    const under = computeVariance(10500, 9000);
    expect(under.difference).toBe(1500);
    expect(under.isOverspent).toBe(false);
    expect(under.thresholdAlert).toBe('warning80');

    const over = computeVariance(8000, 9250);
    expect(over.difference).toBe(-1250);
    expect(over.isOverspent).toBe(true);
    expect(over.thresholdAlert).toBe('exceeded100');

    expect(() => computeVariance(-10, 0)).toThrow();
    expect(() => computeVariance(10, -5)).toThrow();
  });

  it('auto-rolls up nested parent-child subsections', () => {
    const items: SubsectionItem[] = [
      {
        id: 'p1',
        categoryId: 'needs',
        parentId: null,
        name: 'Fashion',
        allocatedAmount: 0,
        actualAmount: 0,
        isFoodLinked: false,
        sortOrder: 0,
        entries: [],
      },
      {
        id: 'c1',
        categoryId: 'needs',
        parentId: 'p1',
        name: 'Grooming',
        allocatedAmount: 1500,
        actualAmount: 1200,
        isFoodLinked: false,
        sortOrder: 0,
        entries: [],
      },
      {
        id: 'c2',
        categoryId: 'needs',
        parentId: 'p1',
        name: 'Shopping',
        allocatedAmount: 3500,
        actualAmount: 4000,
        isFoodLinked: false,
        sortOrder: 1,
        entries: [],
      },
    ];
    const tree = buildSubsectionHierarchy(items);
    expect(tree).toHaveLength(1);
    expect(tree[0].effectiveAllocated).toBe(5000);
    expect(tree[0].effectiveActual).toBe(5200);
    expect(tree[0].variance.difference).toBe(-200);
    expect(tree[0].variance.isOverspent).toBe(true);

    const guardrail = computeAllocationGuardrail(72000, 3000, 80000);
    expect(guardrail.totalIncome).toBe(75000);
    expect(guardrail.isOverAllocated).toBe(true);
    expect(guardrail.unallocatedBalance).toBe(-5000);
  });
});

describe('ShortfallValidator', () => {
  it('stays disabled in initial state before any savings actual is recorded', () => {
    const initial = evaluateSavingsShortfall({
      allocatedSavings: 15000,
      actualSavings: 0,
      reasonText: '',
      hasRecordedActual: false,
    });
    expect(initial.isShortfallActive).toBe(false);
    expect(initial.shortfallAmount).toBe(0);
    expect(initial.canCloseCycle).toBe(true);
  });

  it('enables reason when actual < allocated and blocks cycle close until filled', () => {
    const met = evaluateSavingsShortfall({
      allocatedSavings: 15000,
      actualSavings: 15000,
      reasonText: '',
    });
    expect(met.isShortfallActive).toBe(false);
    expect(met.canCloseCycle).toBe(true);

    const missing = evaluateSavingsShortfall({
      allocatedSavings: 15000,
      actualSavings: 12000,
      reasonText: '   ',
    });
    expect(missing.isShortfallActive).toBe(true);
    expect(missing.shortfallAmount).toBe(3000);
    expect(missing.canCloseCycle).toBe(false);

    const justified = evaluateSavingsShortfall({
      allocatedSavings: 15000,
      actualSavings: 12000,
      reasonText: 'Unexpected medical bill',
    });
    expect(justified.isShortfallActive).toBe(true);
    expect(justified.canCloseCycle).toBe(true);
  });
});

describe('MealCalculator', () => {
  it('evaluates Not Go Home (5,200/=) and Go Home (3,100/=) with null-safe skipped slots', () => {
    const notGoHome = createNotGoHomeMatrix();
    const goHome = createGoHomeMatrix();

    expect(computeTemplateWeeklyTotal(notGoHome)).toBe(5200);
    expect(computeSlotWeeklyTotal(notGoHome, 'breakfast')).toBe(1400);
    expect(computeSlotWeeklyTotal(notGoHome, 'lunch')).toBe(1750);
    expect(computeSlotWeeklyTotal(notGoHome, 'dinner')).toBe(2050);

    expect(computeTemplateWeeklyTotal(goHome)).toBe(3100);
    expect(computeDayTotal(goHome, 6)).toBe(0);
    expect(computeDayTotal(goHome, 7)).toBe(0);
    expect(slotAmountOrZero(null)).toBe(0);
  });

  it('applies per-week overrides without mutating base template and sums monthly total', () => {
    const modes: MealMode[] = [
      { id: 'm1', name: 'Not Go Home', isDefault: true, matrix: createNotGoHomeMatrix() },
      { id: 'm2', name: 'Go Home', isDefault: false, matrix: createGoHomeMatrix() },
    ];
    const assignments: WeeklyModeAssignment[] = [
      {
        id: 'w1',
        weekIndex: 1,
        modeId: 'm1',
        overrideTotal: null,
        overrides: {
          [mealCellKey(6, 'dinner')]: {
            dayOfWeek: 6,
            slot: 'dinner',
            amount: null,
            isSkipped: true,
          },
        },
      },
      { id: 'w2', weekIndex: 2, modeId: 'm2', overrideTotal: null, overrides: {} },
    ];

    const week1 = computeWeekWithOverrides(assignments[0], modes[0]);
    expect(week1.effectiveTotal).toBe(4700); // 5200 - 500
    expect(modes[0].matrix[mealCellKey(6, 'dinner')]).toBe(500);

    const rollup = computeCycleFoodTotal(assignments, modes);
    expect(rollup.monthlyTotal).toBe(7800); // 4700 + 3100
  });
});
