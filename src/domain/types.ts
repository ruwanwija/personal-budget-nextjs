export type BudgetCategoryType = 'savings' | 'wants' | 'needs';

export type CurrencyFormatStyle = 'slash_equals' | 'lkr_decimal' | 'usd_decimal';

export type MealSyncTarget = 'actual' | 'allocated';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface SupplementaryIncome {
  id: string;
  label: string;
  amount: number;
  createdAt: string;
}

export interface SubsectionEntry {
  id: string;
  amount: number;
  note: string;
  entryDate: string;
}

export interface SubsectionItem {
  id: string;
  categoryId: string;
  parentId: string | null;
  name: string;
  allocatedAmount: number;
  actualAmount: number;
  isFoodLinked: boolean;
  sortOrder: number;
  entries: SubsectionEntry[];
}

export interface BudgetCategory {
  id: string;
  name: string;
  categoryType: BudgetCategoryType;
  allocatedAmount: number;
  sortOrder: number;
}

export interface SavingsShortfallLog {
  shortfallAmount: number;
  reasonText: string;
  updatedAt: string;
}

/** Key format: `${dayOfWeek}:${mealSlot}`, where dayOfWeek is 1 (Mon)..7 (Sun) */
export type MealMatrixMap = Record<string, number | null>;

export interface MealMode {
  id: string;
  name: string;
  isDefault: boolean;
  matrix: MealMatrixMap;
}

export interface WeeklyMealOverride {
  dayOfWeek: number;
  slot: MealSlot;
  amount: number | null;
  isSkipped: boolean;
}

export interface WeeklyModeAssignment {
  id: string;
  weekIndex: number;
  modeId: string;
  overrideTotal: number | null;
  overrides: Record<string, WeeklyMealOverride>;
}

export interface BudgetCycle {
  id: string;
  /** ISO date YYYY-MM-DD */
  startDate: string;
  /** ISO date YYYY-MM-DD */
  endDate: string;
  configuredStartDay: number;
  salaryAmount: number;
  isClosed: boolean;
  createdAt: string;
  closedAt: string | null;
  supplementaryIncomes: SupplementaryIncome[];
  categories: BudgetCategory[];
  subsections: SubsectionItem[];
  shortfallLog: SavingsShortfallLog | null;
  savingsActualTouched?: boolean;
  weeklyAssignments: WeeklyModeAssignment[];
}

export interface DefaultSubsectionTemplate {
  id: string;
  categoryType: BudgetCategoryType;
  parentTemplateId: string | null;
  name: string;
  defaultAllocated: number;
  isFoodLinked: boolean;
  sortOrder: number;
}

export interface DefaultCategoryTemplate {
  categoryType: BudgetCategoryType;
  name: string;
  defaultAllocated: number;
  sortOrder: number;
}

export interface AppPreferences {
  cycleStartDay: number;
  pendingNextCycleStartDay: number | null;
  currencyFormat: CurrencyFormatStyle;
  mealSyncTarget: MealSyncTarget;
  defaultSalary: number;
  theme: ThemePreference;
  appLockEnabled: boolean;
  pinHash: string | null;
  notifyCycleStart: boolean;
  notifyThreshold80: boolean;
  notifyThreshold100: boolean;
}

export interface PersistedBudgetState {
  version: number;
  preferences: AppPreferences;
  cycles: BudgetCycle[];
  mealModes: MealMode[];
  defaultCategories: DefaultCategoryTemplate[];
  defaultSubsections: DefaultSubsectionTemplate[];
}
