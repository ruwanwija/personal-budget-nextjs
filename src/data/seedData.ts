import {
  activeCycleForDate,
  CycleWindow,
  splitCycleIntoWeeks,
  todayIsoLocal,
} from '@/domain/cycleDateCalculator';
import { computeCycleFoodTotal, mealCellKey } from '@/domain/mealCalculator';
import {
  AppPreferences,
  BudgetCategory,
  BudgetCycle,
  DefaultCategoryTemplate,
  DefaultSubsectionTemplate,
  MealMatrixMap,
  MealMode,
  MealSyncTarget,
  PersistedBudgetState,
  SavingsHolding,
  SubsectionItem,
  WeeklyModeAssignment,
} from '@/domain/types';

export const DEFAULT_MONTHLY_SALARY = 72000;

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** "Not Go Home" template from Monthly Budget.pdf (Weekly Total = 5,200/=) */
export function createNotGoHomeMatrix(): MealMatrixMap {
  const matrix: MealMatrixMap = {};
  for (let day = 1; day <= 7; day++) {
    matrix[mealCellKey(day, 'breakfast')] = 200;
    matrix[mealCellKey(day, 'lunch')] = 250;
    matrix[mealCellKey(day, 'dinner')] =
      day === 2 ? 250 : day === 6 || day === 7 ? 500 : 200;
  }
  return matrix;
}

/** "Go Home" template from Monthly Budget.pdf (Weekly Total = 3,100/=) */
export function createGoHomeMatrix(): MealMatrixMap {
  const matrix: MealMatrixMap = {};
  for (let day = 1; day <= 7; day++) {
    matrix[mealCellKey(day, 'breakfast')] = day <= 5 ? 200 : null;
    matrix[mealCellKey(day, 'lunch')] = day <= 5 ? 250 : null;
    matrix[mealCellKey(day, 'dinner')] =
      day === 1 || day === 3 || day === 4 ? 200 : day === 2 ? 250 : null;
  }
  return matrix;
}

export function createDefaultMealModes(): MealMode[] {
  return [
    {
      id: 'mode_not_go_home',
      name: 'Not Go Home',
      isDefault: true,
      matrix: createNotGoHomeMatrix(),
    },
    {
      id: 'mode_go_home',
      name: 'Go Home',
      isDefault: false,
      matrix: createGoHomeMatrix(),
    },
  ];
}

export function createDefaultCategoryTemplates(): DefaultCategoryTemplate[] {
  return [
    {
      categoryType: 'savings',
      name: 'Savings and Investments',
      defaultAllocated: 15000,
      sortOrder: 0,
    },
    {
      categoryType: 'wants',
      name: 'Wants',
      defaultAllocated: 36000,
      sortOrder: 1,
    },
    {
      categoryType: 'needs',
      name: 'Needs',
      defaultAllocated: 21000,
      sortOrder: 2,
    },
  ];
}

export function createDefaultSubsectionTemplates(): DefaultSubsectionTemplate[] {
  return [
    // Savings & Investments
    {
      id: 'tpl_sav_1',
      categoryType: 'savings',
      parentTemplateId: null,
      name: 'Monthly Savings',
      defaultAllocated: 10000,
      isFoodLinked: false,
      sortOrder: 0,
    },
    {
      id: 'tpl_sav_2',
      categoryType: 'savings',
      parentTemplateId: null,
      name: 'Investments',
      defaultAllocated: 5000,
      isFoodLinked: false,
      sortOrder: 1,
    },
    // Wants
    {
      id: 'tpl_wants_1',
      categoryType: 'wants',
      parentTemplateId: null,
      name: 'Accommodation',
      defaultAllocated: 10500,
      isFoodLinked: false,
      sortOrder: 0,
    },
    {
      id: 'tpl_wants_2',
      categoryType: 'wants',
      parentTemplateId: null,
      name: 'Food',
      defaultAllocated: 16600,
      isFoodLinked: true,
      sortOrder: 1,
    },
    {
      id: 'tpl_wants_3',
      categoryType: 'wants',
      parentTemplateId: null,
      name: 'Transport',
      defaultAllocated: 8000,
      isFoodLinked: false,
      sortOrder: 2,
    },
    {
      id: 'tpl_wants_4',
      categoryType: 'wants',
      parentTemplateId: null,
      name: 'Amma',
      defaultAllocated: 3000,
      isFoodLinked: false,
      sortOrder: 3,
    },
    // Needs
    {
      id: 'tpl_needs_1',
      categoryType: 'needs',
      parentTemplateId: null,
      name: 'PTE Exam Prep.',
      defaultAllocated: 4300,
      isFoodLinked: false,
      sortOrder: 0,
    },
    {
      id: 'tpl_needs_2',
      categoryType: 'needs',
      parentTemplateId: null,
      name: 'Loan',
      defaultAllocated: 5000,
      isFoodLinked: false,
      sortOrder: 1,
    },
    {
      id: 'tpl_needs_fashion',
      categoryType: 'needs',
      parentTemplateId: null,
      name: 'Fashion',
      defaultAllocated: 0,
      isFoodLinked: false,
      sortOrder: 2,
    },
    {
      id: 'tpl_needs_grooming',
      categoryType: 'needs',
      parentTemplateId: 'tpl_needs_fashion',
      name: 'Grooming',
      defaultAllocated: 1500,
      isFoodLinked: false,
      sortOrder: 0,
    },
    {
      id: 'tpl_needs_shopping',
      categoryType: 'needs',
      parentTemplateId: 'tpl_needs_fashion',
      name: 'Shopping',
      defaultAllocated: 3500,
      isFoodLinked: false,
      sortOrder: 1,
    },
    {
      id: 'tpl_needs_date',
      categoryType: 'needs',
      parentTemplateId: null,
      name: 'Date',
      defaultAllocated: 5000,
      isFoodLinked: false,
      sortOrder: 3,
    },
    {
      id: 'tpl_needs_utilities',
      categoryType: 'needs',
      parentTemplateId: null,
      name: 'Utilities',
      defaultAllocated: 0,
      isFoodLinked: false,
      sortOrder: 4,
    },
    {
      id: 'tpl_needs_soap',
      categoryType: 'needs',
      parentTemplateId: 'tpl_needs_utilities',
      name: 'Soap',
      defaultAllocated: 340,
      isFoodLinked: false,
      sortOrder: 0,
    },
    {
      id: 'tpl_needs_toothpaste',
      categoryType: 'needs',
      parentTemplateId: 'tpl_needs_utilities',
      name: 'Toothpaste',
      defaultAllocated: 300,
      isFoodLinked: false,
      sortOrder: 1,
    },
    {
      id: 'tpl_needs_sticks',
      categoryType: 'needs',
      parentTemplateId: 'tpl_needs_utilities',
      name: 'Sticks',
      defaultAllocated: 100,
      isFoodLinked: false,
      sortOrder: 2,
    },
  ];
}

export function createCycleFromTemplates(params: {
  window: CycleWindow;
  salaryAmount: number;
  categoryTemplates: DefaultCategoryTemplate[];
  subsectionTemplates: DefaultSubsectionTemplate[];
  mealModes: MealMode[];
  mealSyncTarget: MealSyncTarget;
}): BudgetCycle {
  const {
    window,
    salaryAmount,
    categoryTemplates,
    subsectionTemplates,
    mealModes,
    mealSyncTarget,
  } = params;

  const categories: BudgetCategory[] = categoryTemplates.map((tpl) => ({
    id: makeId('cat'),
    name: tpl.name,
    categoryType: tpl.categoryType,
    allocatedAmount: tpl.defaultAllocated,
    sortOrder: tpl.sortOrder,
  }));

  const catByType = new Map(categories.map((c) => [c.categoryType, c]));
  const tplIdToSubId = new Map<string, string>();
  const subsections: SubsectionItem[] = [];

  // Top-level subsections first
  for (const tpl of subsectionTemplates.filter((s) => s.parentTemplateId === null)) {
    const cat = catByType.get(tpl.categoryType);
    if (!cat) continue;
    const id = makeId('sub');
    tplIdToSubId.set(tpl.id, id);
    subsections.push({
      id,
      categoryId: cat.id,
      parentId: null,
      name: tpl.name,
      allocatedAmount: tpl.defaultAllocated,
      actualAmount: 0,
      isFoodLinked: tpl.isFoodLinked,
      sortOrder: tpl.sortOrder,
      entries: [],
    });
  }

  // Nested children
  for (const tpl of subsectionTemplates.filter((s) => s.parentTemplateId !== null)) {
    const cat = catByType.get(tpl.categoryType);
    const parentId = tpl.parentTemplateId
      ? tplIdToSubId.get(tpl.parentTemplateId) ?? null
      : null;
    if (!cat) continue;
    subsections.push({
      id: makeId('sub'),
      categoryId: cat.id,
      parentId,
      name: tpl.name,
      allocatedAmount: tpl.defaultAllocated,
      actualAmount: 0,
      isFoodLinked: tpl.isFoodLinked,
      sortOrder: tpl.sortOrder,
      entries: [],
    });
  }

  const defaultMode =
    mealModes.find((m) => m.isDefault) ?? mealModes[0];
  const altMode = mealModes.length > 1 ? mealModes[1] : defaultMode;

  const weeks = splitCycleIntoWeeks(window);
  const weeklyAssignments: WeeklyModeAssignment[] = weeks.map((w, idx) => ({
    id: makeId('wk'),
    weekIndex: w.weekIndex,
    modeId: idx % 2 === 1 ? altMode.id : defaultMode.id,
    overrideTotal: null,
    overrides: {},
  }));

  const { monthlyTotal } = computeCycleFoodTotal(weeklyAssignments, mealModes);
  const syncedSubsections = subsections.map((s) => {
    if (!s.isFoodLinked) return s;
    return mealSyncTarget === 'actual'
      ? { ...s, actualAmount: monthlyTotal }
      : { ...s, allocatedAmount: monthlyTotal };
  });

  return {
    id: makeId('cyc'),
    startDate: window.startDate,
    endDate: window.endDate,
    configuredStartDay: window.configuredStartDay,
    salaryAmount,
    isClosed: false,
    createdAt: new Date().toISOString(),
    closedAt: null,
    supplementaryIncomes: [],
    categories,
    subsections: syncedSubsections,
    shortfallLog: null,
    weeklyAssignments,
  };
}

export function createDefaultSavingsHoldings(): SavingsHolding[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hold_dialog_fd',
      name: 'Dialog Finance Fixed Deposit',
      institution: 'Dialog Finance',
      holdingType: 'fixed_deposit',
      currentAmount: 0,
      note: 'Fixed Deposit investment',
      updatedAt: now,
    },
    {
      id: 'hold_sampath_fd',
      name: 'Sampath Bank Fixed Deposit',
      institution: 'Sampath Bank',
      holdingType: 'fixed_deposit',
      currentAmount: 0,
      note: 'Fixed Deposit investment',
      updatedAt: now,
    },
    {
      id: 'hold_softlogic_fund',
      name: 'Softlogic Mutual & Income Fund',
      institution: 'Softlogic Investment',
      holdingType: 'mutual_fund',
      currentAmount: 0,
      note: 'Mutual Funds & Income Fund investment',
      updatedAt: now,
    },
  ];
}

export function createInitialSeedState(referenceIso?: string): PersistedBudgetState {
  const preferences: AppPreferences = {
    cycleStartDay: 25,
    pendingNextCycleStartDay: null,
    currencyFormat: 'slash_equals',
    mealSyncTarget: 'actual',
    defaultSalary: DEFAULT_MONTHLY_SALARY,
    theme: 'system',
    appLockEnabled: false,
    pinHash: null,
    notifyCycleStart: true,
    notifyThreshold80: true,
    notifyThreshold100: true,
  };

  const mealModes = createDefaultMealModes();
  const defaultCategories = createDefaultCategoryTemplates();
  const defaultSubsections = createDefaultSubsectionTemplates();
  const window = activeCycleForDate(
    referenceIso ?? todayIsoLocal(),
    preferences.cycleStartDay
  );

  const activeCycle = createCycleFromTemplates({
    window,
    salaryAmount: preferences.defaultSalary,
    categoryTemplates: defaultCategories,
    subsectionTemplates: defaultSubsections,
    mealModes,
    mealSyncTarget: preferences.mealSyncTarget,
  });

  return {
    version: 1,
    preferences,
    cycles: [activeCycle],
    mealModes,
    defaultCategories,
    defaultSubsections,
    loans: [],
    savingsHoldings: createDefaultSavingsHoldings(),
    creditCards: [],
  };
}
