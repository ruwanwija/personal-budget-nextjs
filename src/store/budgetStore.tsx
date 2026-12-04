'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createCycleFromTemplates,
  createDefaultSavingsHoldings,
  createInitialSeedState,
  makeId,
} from '@/data/seedData';
import { formatCurrency } from '@/domain/currencyFormatter';
import {
  activeCycleForDate,
  addDaysIso,
  cycleForSalaryDate,
  formatPrettyDate,
  nextCycleAfter,
  splitCycleIntoWeeks,
  todayIsoLocal,
} from '@/domain/cycleDateCalculator';
import { computeCycleFoodTotal, mealCellKey } from '@/domain/mealCalculator';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import {
  AppPreferences,
  BudgetCategoryType,
  BudgetCycle,
  CreditCardItem,
  CurrencyFormatStyle,
  HoldingType,
  LoanItem,
  MealMode,
  MealSlot,
  MealSyncTarget,
  NextMonthPlan,
  PersistedBudgetState,
  PlannedBudgetItem,
  SavingsHolding,
  ThemePreference,
} from '@/domain/types';
import {
  computeCategorySummaries,
  computeVariance,
  validateNonNegative,
} from '@/domain/varianceCalculator';
import { hashPin } from '@/services/pinCrypto';

const STORAGE_KEY = 'pfm_budget_nextjs_state_v1';

export interface ToastNotice {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

interface BudgetStoreContextValue {
  hydrated: boolean;
  state: PersistedBudgetState;
  activeCycle: BudgetCycle;
  archivedCycles: BudgetCycle[];
  isUnlocked: boolean;
  toasts: ToastNotice[];
  dismissToast: (id: string) => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lockAppNow: () => void;

  // Cycle & Income
  updateSalary: (amount: number) => void;
  updateSalaryDate: (salaryDateIso: string, durationDays?: number) => void;
  addSupplementaryIncome: (label: string, amount: number) => void;
  updateSupplementaryIncome: (
    incomeId: string,
    label: string,
    amount: number
  ) => void;
  deleteSupplementaryIncome: (incomeId: string) => void;
  resetIncome: (mode: 'default' | 'zero') => void;
  applyStartDayToCurrentCycle: (newStartDay: number) => void;
  scheduleStartDayForNextCycle: (newStartDay: number) => void;
  closeActiveCycleAndStartNext: () => { ok: boolean; error?: string };

  // Categories, Subsections & Shortfall
  updateCategoryAllocation: (categoryId: string, allocated: number) => void;
  updateSubsectionValues: (
    subsectionId: string,
    patch: { allocatedAmount?: number; actualAmount?: number }
  ) => void;
  addSubsection: (params: {
    categoryId: string;
    parentId?: string | null;
    name: string;
    allocatedAmount: number;
  }) => void;
  renameSubsection: (subsectionId: string, newName: string) => void;
  deleteSubsection: (subsectionId: string) => void;
  addSubsectionEntry: (
    subsectionId: string,
    amount: number,
    note: string
  ) => void;
  deleteSubsectionEntry: (subsectionId: string, entryId: string) => void;
  saveShortfallReason: (reasonText: string) => void;

  // Meals
  createMealMode: (name: string, copyFromModeId: string | null) => string;
  deleteMealMode: (modeId: string) => void;
  updateTemplateCell: (
    modeId: string,
    dayOfWeek: number,
    slot: MealSlot,
    amount: number | null
  ) => void;
  assignWeekMode: (assignmentId: string, modeId: string) => void;
  setWeekMealOverride: (params: {
    assignmentId: string;
    dayOfWeek: number;
    slot: MealSlot;
    amount: number | null;
    isSkipped: boolean;
  }) => void;
  clearWeekMealOverride: (
    assignmentId: string,
    dayOfWeek: number,
    slot: MealSlot
  ) => void;

  // Loans
  loans: LoanItem[];
  addLoan: (params: {
    name: string;
    lender: string;
    linkedHoldingId?: string | null;
    principalAmount: number;
    paidAmount: number;
    monthlyInstallment: number;
    interestRate?: number;
    dueDay?: number | null;
  }) => void;
  updateLoan: (
    loanId: string,
    patch: {
      name: string;
      lender: string;
      linkedHoldingId?: string | null;
      principalAmount: number;
      paidAmount: number;
      monthlyInstallment: number;
      interestRate?: number;
      dueDay?: number | null;
    }
  ) => void;
  deleteLoan: (loanId: string) => void;
  addLoanPayment: (loanId: string, amount: number, note: string) => void;
  deleteLoanPayment: (loanId: string, paymentId: string) => void;

  // Savings & Investment Holdings (Portfolio)
  savingsHoldings: SavingsHolding[];
  addSavingsHolding: (params: {
    name: string;
    institution: string;
    holdingType: HoldingType;
    currentAmount: number;
    interestRate?: number;
    maturityDate?: string | null;
    note?: string;
  }) => void;
  updateSavingsHolding: (
    holdingId: string,
    patch: {
      name: string;
      institution: string;
      holdingType: HoldingType;
      currentAmount: number;
      interestRate?: number;
      maturityDate?: string | null;
      note?: string;
    }
  ) => void;
  deleteSavingsHolding: (holdingId: string) => void;
  adjustSavingsHoldingAmount: (
    holdingId: string,
    amount: number,
    kind: 'add' | 'withdraw',
    purpose?: string,
    depositId?: string | null
  ) => void;
  deleteHoldingWithdrawal: (holdingId: string, withdrawalId: string) => void;
  addFixedDepositEntry: (
    holdingId: string,
    entry: {
      name: string;
      amount: number;
      interestRate?: number;
      maturityDate?: string | null;
      note?: string;
    }
  ) => void;
  deleteFixedDepositEntry: (holdingId: string, entryId: string) => void;

  // Credit Cards
  creditCards: CreditCardItem[];
  addCreditCard: (params: {
    name: string;
    bank: string;
    creditLimit: number;
    currentBalance: number;
    statementDay?: number | null;
    dueDay?: number | null;
    last4?: string;
  }) => void;
  updateCreditCard: (
    cardId: string,
    patch: {
      name: string;
      bank: string;
      creditLimit: number;
      currentBalance: number;
      statementDay?: number | null;
      dueDay?: number | null;
      last4?: string;
    }
  ) => void;
  deleteCreditCard: (cardId: string) => void;
  addCreditCardTransaction: (
    cardId: string,
    kind: 'spend' | 'payment' | 'claim',
    amount: number,
    note: string,
    minimumAmount?: number
  ) => void;
  deleteCreditCardTransaction: (cardId: string, txId: string) => void;

  // Next Month Budget Planner
  nextMonthPlan: NextMonthPlan;
  updateNextMonthPlanMeta: (patch: {
    expectedSalary?: number;
    expectedExtraIncome?: number;
    notes?: string;
  }) => void;
  updateNextMonthCategoryTarget: (
    categoryType: BudgetCategoryType,
    amount: number
  ) => void;
  addNextMonthPlanItem: (params: {
    categoryType: BudgetCategoryType;
    name: string;
    plannedAmount: number;
    note?: string;
  }) => void;
  updateNextMonthPlanItem: (
    itemId: string,
    patch: { name?: string; plannedAmount?: number; note?: string }
  ) => void;
  deleteNextMonthPlanItem: (itemId: string) => void;
  copyCurrentCycleToNextMonthPlan: () => void;
  applyNextMonthPlanToDefaults: () => void;
  applyNextMonthPlanToBudget: () => void;

  // Preferences, Templates, Security & Backup
  setCurrencyFormat: (style: CurrencyFormatStyle) => void;
  setMealSyncTarget: (target: MealSyncTarget) => void;
  setTheme: (theme: ThemePreference) => void;
  setDefaultSalary: (salary: number) => void;
  updateDefaultCategoryTemplate: (
    categoryType: BudgetCategoryType,
    allocated: number
  ) => void;
  setNotificationPref: (
    key: 'notifyCycleStart' | 'notifyThreshold80' | 'notifyThreshold100',
    value: boolean
  ) => void;
  setAppPin: (pin: string) => Promise<void>;
  setAppLockEnabled: (enabled: boolean) => void;
  restoreFromBackup: (backup: PersistedBudgetState) => void;
}

const BudgetStoreContext = createContext<BudgetStoreContextValue | null>(null);

function syncFoodInCycle(
  cycle: BudgetCycle,
  mealModes: MealMode[],
  syncTarget: MealSyncTarget
): BudgetCycle {
  if (cycle.isClosed) return cycle;
  const { monthlyTotal } = computeCycleFoodTotal(
    cycle.weeklyAssignments,
    mealModes
  );
  return {
    ...cycle,
    subsections: cycle.subsections.map((s) => {
      if (!s.isFoodLinked) return s;
      return syncTarget === 'actual'
        ? { ...s, actualAmount: monthlyTotal }
        : { ...s, allocatedAmount: monthlyTotal };
    }),
  };
}

/**
 * Automatically archives the active cycle and starts the next 30-day cycle
 * once all 30 days of the previous cycle have passed (today > endDate),
 * applying any saved NextMonthPlan to the newly created cycle.
 */
function autoRolloverIfCycleEnded(
  current: PersistedBudgetState,
  todayIso: string
): { nextState: PersistedBudgetState; rolledOver: boolean } {
  const openCycle = current.cycles.find((c) => !c.isClosed);
  if (!openCycle || todayIso <= openCycle.endDate) {
    return { nextState: current, rolledOver: false };
  }

  const nextStartIso = addDaysIso(openCycle.endDate, 1);
  const nextWindow = cycleForSalaryDate(nextStartIso, 30);
  const plan = current.nextMonthPlan;

  const baseSalary = plan ? plan.expectedSalary : openCycle.salaryAmount;
  const baseCategories = plan
    ? current.defaultCategories.map((dc) => ({
        ...dc,
        defaultAllocated: plan.categoryTargets[dc.categoryType],
      }))
    : current.defaultCategories;

  let nextCycle = createCycleFromTemplates({
    window: nextWindow,
    salaryAmount: baseSalary,
    categoryTemplates: baseCategories,
    subsectionTemplates: current.defaultSubsections,
    mealModes: current.mealModes,
    mealSyncTarget: current.preferences.mealSyncTarget,
  });

  if (plan) {
    const catIdByType = new Map<BudgetCategoryType, string>();
    for (const c of nextCycle.categories) {
      catIdByType.set(c.categoryType, c.id);
    }

    const sortCounters: Record<BudgetCategoryType, number> = {
      savings: 0,
      wants: 0,
      needs: 0,
    };

    const plannedSubsections = plan.items
      .map((item) => {
        const catId = catIdByType.get(item.categoryType);
        if (!catId) return null;
        const order = sortCounters[item.categoryType]++;
        const isFoodLinked =
          item.categoryType === 'wants' &&
          item.name.trim().toLowerCase() === 'food';
        return {
          id: makeId('sub'),
          categoryId: catId,
          parentId: null,
          name: item.name.trim(),
          allocatedAmount: item.plannedAmount,
          actualAmount: 0,
          isFoodLinked,
          sortOrder: order,
          entries: [],
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    nextCycle = syncFoodInCycle(
      {
        ...nextCycle,
        supplementaryIncomes:
          plan.expectedExtraIncome > 0
            ? [
                {
                  id: makeId('inc'),
                  label: 'Planned Extra Income',
                  amount: plan.expectedExtraIncome,
                  createdAt: new Date().toISOString(),
                },
              ]
            : [],
        subsections:
          plannedSubsections.length > 0
            ? plannedSubsections
            : nextCycle.subsections,
      },
      current.mealModes,
      current.preferences.mealSyncTarget
    );
  }

  const archivedOpen: BudgetCycle = {
    ...openCycle,
    isClosed: true,
    closedAt: new Date().toISOString(),
  };

  const nextCycles = [
    nextCycle,
    ...current.cycles.map((c) => (c.id === openCycle.id ? archivedOpen : c)),
  ];

  return {
    rolledOver: true,
    nextState: {
      ...current,
      cycles: nextCycles,
      preferences: {
        ...current.preferences,
        defaultSalary: baseSalary,
      },
      defaultCategories: baseCategories,
      nextMonthPlan: undefined,
    },
  };
}

export function BudgetStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<PersistedBudgetState>(() =>
    createInitialSeedState()
  );
  const [hydrated, setHydrated] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const notifiedThresholdsRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback(
    (
      title: string,
      tone: ToastNotice['tone'] = 'info',
      description?: string
    ) => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedBudgetState;
        if (parsed && Array.isArray(parsed.cycles) && parsed.cycles.length > 0) {
          const seededFlag = localStorage.getItem(
            'pfm_softlogic_holding_seeded_v1'
          );
          if (!seededFlag) {
            const existing =
              parsed.savingsHoldings ?? createDefaultSavingsHoldings();
            const hasSoftlogic = existing.some(
              (h) => h.id === 'hold_softlogic_fund'
            );
            if (!hasSoftlogic) {
              const softlogicDefault = createDefaultSavingsHoldings().find(
                (h) => h.id === 'hold_softlogic_fund'
              );
              if (softlogicDefault) {
                parsed.savingsHoldings = [...existing, softlogicDefault];
              }
            }
            localStorage.setItem('pfm_softlogic_holding_seeded_v1', '1');
          }
          const { nextState, rolledOver } = autoRolloverIfCycleEnded(
            parsed,
            todayIsoLocal()
          );
          setState(nextState);
          if (rolledOver) {
            pushToast(
              'New 30-Day Cycle Started',
              'success',
              'Your planned next month budget was automatically applied.'
            );
          }
          if (
            nextState.preferences.appLockEnabled &&
            nextState.preferences.pinHash
          ) {
            setIsUnlocked(false);
          }
        }
      }
    } catch {
      // Fallback to seeded initial state
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist to localStorage on every state update
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, hydrated]);

  // Apply light/dark theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    const pref = state.preferences.theme;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = pref === 'dark' || (pref === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
  }, [state.preferences.theme]);

  const activeCycle = useMemo(() => {
    const open = state.cycles.find((c) => !c.isClosed);
    return open ?? state.cycles[0];
  }, [state.cycles]);

  const archivedCycles = useMemo(() => {
    return state.cycles
      .filter((c) => c.isClosed)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [state.cycles]);

  const loans = useMemo(() => state.loans ?? [], [state.loans]);

  const savingsHoldings = useMemo(
    () => state.savingsHoldings ?? createDefaultSavingsHoldings(),
    [state.savingsHoldings]
  );

  const creditCards = useMemo(
    () => state.creditCards ?? [],
    [state.creditCards]
  );

  const buildPlanFromCycle = useCallback((cycle: BudgetCycle): NextMonthPlan => {
    const targets: Record<BudgetCategoryType, number> = {
      savings: 0,
      wants: 0,
      needs: 0,
    };
    const catTypeById = new Map<string, BudgetCategoryType>();
    for (const c of cycle.categories) {
      targets[c.categoryType] = c.allocatedAmount;
      catTypeById.set(c.id, c.categoryType);
    }
    const items: PlannedBudgetItem[] = cycle.subsections
      .filter((s) => s.parentId === null)
      .map((s) => ({
        id: makeId('plan'),
        categoryType: catTypeById.get(s.categoryId) ?? 'wants',
        name: s.name,
        plannedAmount: s.allocatedAmount,
      }));
    const suppTotal = cycle.supplementaryIncomes.reduce(
      (sum, i) => sum + i.amount,
      0
    );
    return {
      expectedSalary: cycle.salaryAmount,
      expectedExtraIncome: suppTotal,
      categoryTargets: targets,
      items,
      notes: '',
      updatedAt: new Date().toISOString(),
    };
  }, []);

  const nextMonthPlan = useMemo(
    () => state.nextMonthPlan ?? buildPlanFromCycle(activeCycle),
    [state.nextMonthPlan, buildPlanFromCycle, activeCycle]
  );

  const updateActiveCycle = useCallback(
    (updater: (cycle: BudgetCycle, full: PersistedBudgetState) => BudgetCycle) => {
      setState((prev) => {
        const idx = prev.cycles.findIndex((c) => !c.isClosed);
        if (idx === -1) return prev;
        const nextCycles = [...prev.cycles];
        nextCycles[idx] = updater(nextCycles[idx], prev);
        return { ...prev, cycles: nextCycles };
      });
    },
    []
  );

  const checkThresholdAlert = useCallback(
    (
      cycleId: string,
      subId: string,
      subName: string,
      allocated: number,
      actual: number,
      prefs: AppPreferences
    ) => {
      const v = computeVariance(allocated, actual);
      if (v.thresholdAlert === 'none') return;
      if (v.thresholdAlert === 'warning80' && !prefs.notifyThreshold80) return;
      if (v.thresholdAlert === 'exceeded100' && !prefs.notifyThreshold100) return;

      const key = `${cycleId}:${subId}:${v.thresholdAlert}`;
      if (notifiedThresholdsRef.current.has(key)) return;
      notifiedThresholdsRef.current.add(key);

      const actualStr = formatCurrency(actual, prefs.currencyFormat);
      const allocStr = formatCurrency(allocated, prefs.currencyFormat);
      if (v.thresholdAlert === 'exceeded100') {
        pushToast(
          `${subName} reached 100% of budget`,
          'danger',
          `Spent ${actualStr} of ${allocStr} allocated.`
        );
      } else {
        pushToast(
          `${subName} reached 80% of budget`,
          'warning',
          `Spent ${actualStr} of ${allocStr} allocated.`
        );
      }
    },
    [pushToast]
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      if (!state.preferences.pinHash) {
        setIsUnlocked(true);
        return true;
      }
      const hashed = await hashPin(pin);
      if (hashed === state.preferences.pinHash) {
        setIsUnlocked(true);
        return true;
      }
      return false;
    },
    [state.preferences.pinHash]
  );

  const lockAppNow = useCallback(() => {
    if (state.preferences.appLockEnabled && state.preferences.pinHash) {
      setIsUnlocked(false);
    }
  }, [state.preferences.appLockEnabled, state.preferences.pinHash]);

  // --- Cycle & Income ---
  const updateSalary = useCallback(
    (amount: number) => {
      validateNonNegative(amount, 'salary');
      updateActiveCycle((c) => ({ ...c, salaryAmount: amount }));
    },
    [updateActiveCycle]
  );

  const updateSalaryDate = useCallback(
    (salaryDateIso: string, durationDays = 30) => {
      const window = cycleForSalaryDate(salaryDateIso, durationDays);
      const spans = splitCycleIntoWeeks(window);
      setState((prev) => {
        const defaultMode =
          prev.mealModes.find((m) => m.isDefault) ?? prev.mealModes[0];
        const nextCycles = prev.cycles.map((c) => {
          if (c.isClosed) return c;
          const existing = [...c.weeklyAssignments].sort(
            (a, b) => a.weekIndex - b.weekIndex
          );
          const adjusted = spans.map((sp, i) => {
            if (i < existing.length) {
              return { ...existing[i], weekIndex: sp.weekIndex };
            }
            return {
              id: makeId('wk'),
              weekIndex: sp.weekIndex,
              modeId: defaultMode.id,
              overrideTotal: null,
              overrides: {},
            };
          });
          const updated: BudgetCycle = {
            ...c,
            startDate: window.startDate,
            endDate: window.endDate,
            configuredStartDay: window.configuredStartDay,
            weeklyAssignments: adjusted,
          };
          return syncFoodInCycle(
            updated,
            prev.mealModes,
            prev.preferences.mealSyncTarget
          );
        });

        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            cycleStartDay: window.configuredStartDay,
            pendingNextCycleStartDay: null,
          },
          cycles: nextCycles,
        };
      });

      pushToast(
        'Salary date updated',
        'success',
        `30-day cycle: ${formatPrettyDate(window.startDate)} – ${formatPrettyDate(window.endDate)}`
      );
    },
    [pushToast]
  );

  const addSupplementaryIncome = useCallback(
    (label: string, amount: number) => {
      validateNonNegative(amount, 'income');
      const trimmed = label.trim();
      if (!trimmed) return;
      updateActiveCycle((c) => ({
        ...c,
        supplementaryIncomes: [
          {
            id: makeId('inc'),
            label: trimmed,
            amount,
            createdAt: new Date().toISOString(),
          },
          ...c.supplementaryIncomes,
        ],
      }));
    },
    [updateActiveCycle]
  );

  const updateSupplementaryIncome = useCallback(
    (incomeId: string, label: string, amount: number) => {
      validateNonNegative(amount, 'income');
      const trimmed = label.trim();
      if (!trimmed) return;
      updateActiveCycle((c) => ({
        ...c,
        supplementaryIncomes: c.supplementaryIncomes.map((i) =>
          i.id === incomeId ? { ...i, label: trimmed, amount } : i
        ),
      }));
    },
    [updateActiveCycle]
  );

  const deleteSupplementaryIncome = useCallback(
    (incomeId: string) => {
      updateActiveCycle((c) => ({
        ...c,
        supplementaryIncomes: c.supplementaryIncomes.filter(
          (i) => i.id !== incomeId
        ),
      }));
    },
    [updateActiveCycle]
  );

  const resetIncome = useCallback(
    (mode: 'default' | 'zero') => {
      updateActiveCycle((c, full) => ({
        ...c,
        salaryAmount: mode === 'zero' ? 0 : full.preferences.defaultSalary,
        supplementaryIncomes: [],
      }));
      pushToast(
        mode === 'zero'
          ? 'Monthly income reset to 0'
          : 'Monthly income reset to default salary',
        'info',
        'All extra income entries for this cycle were cleared.'
      );
    },
    [updateActiveCycle, pushToast]
  );

  const applyStartDayToCurrentCycle = useCallback(
    (newStartDay: number) => {
      const window = activeCycleForDate(todayIsoLocal(), newStartDay);
      const spans = splitCycleIntoWeeks(window);
      setState((prev) => {
        const defaultMode =
          prev.mealModes.find((m) => m.isDefault) ?? prev.mealModes[0];
        const nextCycles = prev.cycles.map((c) => {
          if (c.isClosed) return c;
          const existing = [...c.weeklyAssignments].sort(
            (a, b) => a.weekIndex - b.weekIndex
          );
          const adjusted = spans.map((sp, i) => {
            if (i < existing.length) {
              return { ...existing[i], weekIndex: sp.weekIndex };
            }
            return {
              id: makeId('wk'),
              weekIndex: sp.weekIndex,
              modeId: defaultMode.id,
              overrideTotal: null,
              overrides: {},
            };
          });
          const updated: BudgetCycle = {
            ...c,
            startDate: window.startDate,
            endDate: window.endDate,
            configuredStartDay: newStartDay,
            weeklyAssignments: adjusted,
          };
          return syncFoodInCycle(
            updated,
            prev.mealModes,
            prev.preferences.mealSyncTarget
          );
        });

        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            cycleStartDay: newStartDay,
            pendingNextCycleStartDay: null,
          },
          cycles: nextCycles,
        };
      });
      pushToast(
        `Active cycle updated to start on day ${newStartDay}`,
        'success'
      );
    },
    [pushToast]
  );

  const scheduleStartDayForNextCycle = useCallback(
    (newStartDay: number) => {
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          pendingNextCycleStartDay: newStartDay,
        },
      }));
      pushToast(
        `Start day ${newStartDay} scheduled for your next cycle`,
        'info'
      );
    },
    [pushToast]
  );

  const closeActiveCycleAndStartNext = useCallback((): {
    ok: boolean;
    error?: string;
  } => {
    const suppTotal = activeCycle.supplementaryIncomes.reduce(
      (s, i) => s + i.amount,
      0
    );
    const categories = computeCategorySummaries(
      activeCycle.categories,
      activeCycle.subsections,
      activeCycle.salaryAmount + suppTotal
    );
    const savingsCat = categories.find((c) => c.type === 'savings');
    const shortfall = evaluateSavingsShortfall({
      allocatedSavings: savingsCat?.allocatedAmount ?? 0,
      actualSavings: savingsCat?.actualTotal ?? 0,
      reasonText: activeCycle.shortfallLog?.reasonText ?? '',
    });

    if (!shortfall.canCloseCycle) {
      return {
        ok: false,
        error:
          shortfall.validationError ??
          'Please record a reason for the savings shortfall before closing.',
      };
    }

    const nextStartDay =
      state.preferences.pendingNextCycleStartDay ??
      state.preferences.cycleStartDay;
    const nextWindow = nextCycleAfter(activeCycle, nextStartDay);

    setState((prev) => {
      const archived = prev.cycles.map((c) => {
        if (c.id !== activeCycle.id) return c;
        return {
          ...c,
          isClosed: true,
          closedAt: new Date().toISOString(),
          shortfallLog: shortfall.isShortfallActive
            ? {
                shortfallAmount: shortfall.shortfallAmount,
                reasonText: shortfall.reasonText.trim(),
                updatedAt: new Date().toISOString(),
              }
            : null,
        };
      });

      const nextCycle = createCycleFromTemplates({
        window: nextWindow,
        salaryAmount: activeCycle.salaryAmount,
        categoryTemplates: prev.defaultCategories,
        subsectionTemplates: prev.defaultSubsections,
        mealModes: prev.mealModes,
        mealSyncTarget: prev.preferences.mealSyncTarget,
      });

      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          cycleStartDay: nextStartDay,
          pendingNextCycleStartDay: null,
        },
        cycles: [nextCycle, ...archived],
      };
    });

    if (state.preferences.notifyCycleStart) {
      pushToast(
        'Cycle archived & new cycle started',
        'success',
        `New active period: ${nextWindow.startDate} to ${nextWindow.endDate}`
      );
    }
    return { ok: true };
  }, [activeCycle, state.preferences, pushToast]);

  // --- Categories & Subsections ---
  const updateCategoryAllocation = useCallback(
    (categoryId: string, allocated: number) => {
      validateNonNegative(allocated, 'allocated');
      updateActiveCycle((c) => ({
        ...c,
        categories: c.categories.map((cat) =>
          cat.id === categoryId ? { ...cat, allocatedAmount: allocated } : cat
        ),
      }));
    },
    [updateActiveCycle]
  );

  const updateSubsectionValues = useCallback(
    (
      subsectionId: string,
      patch: { allocatedAmount?: number; actualAmount?: number }
    ) => {
      if (patch.allocatedAmount !== undefined) {
        validateNonNegative(patch.allocatedAmount, 'allocated');
      }
      if (patch.actualAmount !== undefined) {
        validateNonNegative(patch.actualAmount, 'actual');
      }
      updateActiveCycle((c, full) => {
        const savingsCatIds = new Set(
          c.categories
            .filter((cat) => cat.categoryType === 'savings')
            .map((cat) => cat.id)
        );
        let touchedSavings = Boolean(c.savingsActualTouched);

        const nextSubs = c.subsections.map((s) => {
          if (s.id !== subsectionId) return s;
          if (
            patch.actualAmount !== undefined &&
            savingsCatIds.has(s.categoryId)
          ) {
            touchedSavings = true;
          }
          const updated = {
            ...s,
            allocatedAmount: patch.allocatedAmount ?? s.allocatedAmount,
            actualAmount: patch.actualAmount ?? s.actualAmount,
          };
          checkThresholdAlert(
            c.id,
            updated.id,
            updated.name,
            updated.allocatedAmount,
            updated.actualAmount,
            full.preferences
          );
          return updated;
        });
        return {
          ...c,
          subsections: nextSubs,
          savingsActualTouched: touchedSavings,
        };
      });
    },
    [updateActiveCycle, checkThresholdAlert]
  );

  const addSubsection = useCallback(
    (params: {
      categoryId: string;
      parentId?: string | null;
      name: string;
      allocatedAmount: number;
    }) => {
      const trimmed = params.name.trim();
      if (!trimmed) return;
      validateNonNegative(params.allocatedAmount, 'allocated');
      updateActiveCycle((c) => {
        const siblings = c.subsections.filter(
          (s) =>
            s.categoryId === params.categoryId &&
            s.parentId === (params.parentId ?? null)
        );
        return {
          ...c,
          subsections: [
            ...c.subsections,
            {
              id: makeId('sub'),
              categoryId: params.categoryId,
              parentId: params.parentId ?? null,
              name: trimmed,
              allocatedAmount: params.allocatedAmount,
              actualAmount: 0,
              isFoodLinked: false,
              sortOrder: siblings.length,
              entries: [],
            },
          ],
        };
      });
    },
    [updateActiveCycle]
  );

  const renameSubsection = useCallback(
    (subsectionId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      updateActiveCycle((c) => ({
        ...c,
        subsections: c.subsections.map((s) =>
          s.id === subsectionId ? { ...s, name: trimmed } : s
        ),
      }));
    },
    [updateActiveCycle]
  );

  const deleteSubsection = useCallback(
    (subsectionId: string) => {
      updateActiveCycle((c) => ({
        ...c,
        subsections: c.subsections.filter(
          (s) => s.id !== subsectionId && s.parentId !== subsectionId
        ),
      }));
    },
    [updateActiveCycle]
  );

  const addSubsectionEntry = useCallback(
    (subsectionId: string, amount: number, note: string) => {
      validateNonNegative(amount, 'entryAmount');
      updateActiveCycle((c, full) => {
        const savingsCatIds = new Set(
          c.categories
            .filter((cat) => cat.categoryType === 'savings')
            .map((cat) => cat.id)
        );
        let touchedSavings = Boolean(c.savingsActualTouched);

        const nextSubs = c.subsections.map((s) => {
          if (s.id !== subsectionId) return s;
          if (savingsCatIds.has(s.categoryId)) {
            touchedSavings = true;
          }
          const nextEntries = [
            {
              id: makeId('ent'),
              amount,
              note: note.trim(),
              entryDate: new Date().toISOString(),
            },
            ...s.entries,
          ];
          const nextActual = nextEntries.reduce((sum, e) => sum + e.amount, 0);
          checkThresholdAlert(
            c.id,
            s.id,
            s.name,
            s.allocatedAmount,
            nextActual,
            full.preferences
          );
          return { ...s, entries: nextEntries, actualAmount: nextActual };
        });

        return {
          ...c,
          subsections: nextSubs,
          savingsActualTouched: touchedSavings,
        };
      });
    },
    [updateActiveCycle, checkThresholdAlert]
  );

  const deleteSubsectionEntry = useCallback(
    (subsectionId: string, entryId: string) => {
      updateActiveCycle((c) => ({
        ...c,
        subsections: c.subsections.map((s) => {
          if (s.id !== subsectionId) return s;
          const nextEntries = s.entries.filter((e) => e.id !== entryId);
          const nextActual = nextEntries.reduce((sum, e) => sum + e.amount, 0);
          return { ...s, entries: nextEntries, actualAmount: nextActual };
        }),
      }));
    },
    [updateActiveCycle]
  );

  const saveShortfallReason = useCallback(
    (reasonText: string) => {
      updateActiveCycle((c) => {
        const suppTotal = c.supplementaryIncomes.reduce(
          (s, i) => s + i.amount,
          0
        );
        const categories = computeCategorySummaries(
          c.categories,
          c.subsections,
          c.salaryAmount + suppTotal
        );
        const sav = categories.find((x) => x.type === 'savings');
        const shortfallAmt = Math.max(
          0,
          (sav?.allocatedAmount ?? 0) - (sav?.actualTotal ?? 0)
        );
        return {
          ...c,
          shortfallLog: {
            shortfallAmount: shortfallAmt,
            reasonText,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [updateActiveCycle]
  );

  // --- Meals ---
  const createMealMode = useCallback(
    (name: string, copyFromModeId: string | null): string => {
      const trimmed = name.trim();
      const newId = makeId('mode');
      setState((prev) => {
        const source = copyFromModeId
          ? prev.mealModes.find((m) => m.id === copyFromModeId)
          : undefined;
        const matrix = source ? { ...source.matrix } : {};
        return {
          ...prev,
          mealModes: [
            ...prev.mealModes,
            { id: newId, name: trimmed || 'Custom Mode', isDefault: false, matrix },
          ],
        };
      });
      return newId;
    },
    []
  );

  const deleteMealMode = useCallback((modeId: string) => {
    setState((prev) => {
      if (prev.mealModes.length <= 1) return prev;
      const nextModes = prev.mealModes.filter((m) => m.id !== modeId);
      const fallbackId = nextModes[0].id;
      const nextCycles = prev.cycles.map((c) => {
        if (c.isClosed) return c;
        const updated: BudgetCycle = {
          ...c,
          weeklyAssignments: c.weeklyAssignments.map((w) =>
            w.modeId === modeId ? { ...w, modeId: fallbackId } : w
          ),
        };
        return syncFoodInCycle(
          updated,
          nextModes,
          prev.preferences.mealSyncTarget
        );
      });
      return { ...prev, mealModes: nextModes, cycles: nextCycles };
    });
  }, []);

  const updateTemplateCell = useCallback(
    (
      modeId: string,
      dayOfWeek: number,
      slot: MealSlot,
      amount: number | null
    ) => {
      if (amount !== null) validateNonNegative(amount, 'mealCost');
      const key = mealCellKey(dayOfWeek, slot);
      setState((prev) => {
        const nextModes = prev.mealModes.map((m) =>
          m.id === modeId
            ? { ...m, matrix: { ...m.matrix, [key]: amount } }
            : m
        );
        const nextCycles = prev.cycles.map((c) =>
          syncFoodInCycle(c, nextModes, prev.preferences.mealSyncTarget)
        );
        return { ...prev, mealModes: nextModes, cycles: nextCycles };
      });
    },
    []
  );

  const assignWeekMode = useCallback(
    (assignmentId: string, modeId: string) => {
      setState((prev) => {
        const nextCycles = prev.cycles.map((c) => {
          if (c.isClosed) return c;
          const updated: BudgetCycle = {
            ...c,
            weeklyAssignments: c.weeklyAssignments.map((w) =>
              w.id === assignmentId
                ? { ...w, modeId, overrideTotal: null, overrides: {} }
                : w
            ),
          };
          return syncFoodInCycle(
            updated,
            prev.mealModes,
            prev.preferences.mealSyncTarget
          );
        });
        return { ...prev, cycles: nextCycles };
      });
    },
    []
  );

  const setWeekMealOverride = useCallback(
    (params: {
      assignmentId: string;
      dayOfWeek: number;
      slot: MealSlot;
      amount: number | null;
      isSkipped: boolean;
    }) => {
      if (!params.isSkipped && params.amount !== null) {
        validateNonNegative(params.amount, 'mealCost');
      }
      const key = mealCellKey(params.dayOfWeek, params.slot);
      setState((prev) => {
        const nextCycles = prev.cycles.map((c) => {
          if (c.isClosed) return c;
          const updated: BudgetCycle = {
            ...c,
            weeklyAssignments: c.weeklyAssignments.map((w) => {
              if (w.id !== params.assignmentId) return w;
              return {
                ...w,
                overrides: {
                  ...w.overrides,
                  [key]: {
                    dayOfWeek: params.dayOfWeek,
                    slot: params.slot,
                    amount: params.isSkipped ? null : params.amount,
                    isSkipped: params.isSkipped,
                  },
                },
              };
            }),
          };
          return syncFoodInCycle(
            updated,
            prev.mealModes,
            prev.preferences.mealSyncTarget
          );
        });
        return { ...prev, cycles: nextCycles };
      });
    },
    []
  );

  const clearWeekMealOverride = useCallback(
    (assignmentId: string, dayOfWeek: number, slot: MealSlot) => {
      const key = mealCellKey(dayOfWeek, slot);
      setState((prev) => {
        const nextCycles = prev.cycles.map((c) => {
          if (c.isClosed) return c;
          const updated: BudgetCycle = {
            ...c,
            weeklyAssignments: c.weeklyAssignments.map((w) => {
              if (w.id !== assignmentId) return w;
              const nextOv = { ...w.overrides };
              delete nextOv[key];
              return { ...w, overrides: nextOv };
            }),
          };
          return syncFoodInCycle(
            updated,
            prev.mealModes,
            prev.preferences.mealSyncTarget
          );
        });
        return { ...prev, cycles: nextCycles };
      });
    },
    []
  );

  // --- Preferences & Backup ---
  const setCurrencyFormat = useCallback((style: CurrencyFormatStyle) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, currencyFormat: style },
    }));
  }, []);

  const setMealSyncTarget = useCallback((target: MealSyncTarget) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, mealSyncTarget: target },
      cycles: prev.cycles.map((c) =>
        syncFoodInCycle(c, prev.mealModes, target)
      ),
    }));
  }, []);

  const setTheme = useCallback((theme: ThemePreference) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, theme },
    }));
  }, []);

  const setDefaultSalary = useCallback((salary: number) => {
    validateNonNegative(salary, 'defaultSalary');
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, defaultSalary: salary },
    }));
  }, []);

  const updateDefaultCategoryTemplate = useCallback(
    (categoryType: BudgetCategoryType, allocated: number) => {
      validateNonNegative(allocated, 'allocated');
      setState((prev) => ({
        ...prev,
        defaultCategories: prev.defaultCategories.map((t) =>
          t.categoryType === categoryType
            ? { ...t, defaultAllocated: allocated }
            : t
        ),
      }));
    },
    []
  );

  const setNotificationPref = useCallback(
    (
      key: 'notifyCycleStart' | 'notifyThreshold80' | 'notifyThreshold100',
      value: boolean
    ) => {
      setState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, [key]: value },
      }));
    },
    []
  );

  const setAppPin = useCallback(
    async (pin: string) => {
      const hashed = await hashPin(pin);
      setState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, pinHash: hashed },
      }));
      pushToast('App PIN saved securely on this device', 'success');
    },
    [pushToast]
  );

  const setAppLockEnabled = useCallback((enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, appLockEnabled: enabled },
    }));
  }, []);

  const restoreFromBackup = useCallback(
    (backup: PersistedBudgetState) => {
      setState(backup);
      pushToast('Backup restored successfully', 'success');
    },
    [pushToast]
  );

  // Loans
  const addLoan = useCallback(
    (params: {
      name: string;
      lender: string;
      linkedHoldingId?: string | null;
      principalAmount: number;
      paidAmount: number;
      monthlyInstallment: number;
      interestRate?: number;
      dueDay?: number | null;
    }) => {
      const name = params.name.trim();
      if (!name) return;
      const principal = validateNonNegative(params.principalAmount, 'principal');
      const paid = validateNonNegative(params.paidAmount, 'paidAmount');
      const installment = validateNonNegative(
        params.monthlyInstallment,
        'monthlyInstallment'
      );
      const newLoan: LoanItem = {
        id: makeId('loan'),
        name,
        lender: params.lender.trim(),
        linkedHoldingId: params.linkedHoldingId || null,
        principalAmount: principal,
        paidAmount: paid,
        monthlyInstallment: installment,
        interestRate:
          params.interestRate !== undefined && Number.isFinite(params.interestRate)
            ? Math.max(0, params.interestRate)
            : undefined,
        dueDay:
          params.dueDay && params.dueDay >= 1
            ? Math.floor(params.dueDay)
            : null,
        payments: [],
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        loans: [newLoan, ...(prev.loans ?? [])],
      }));
      pushToast('Loan Added', 'success', name);
    },
    [pushToast]
  );

  const updateLoan = useCallback(
    (
      loanId: string,
      patch: {
        name: string;
        lender: string;
        linkedHoldingId?: string | null;
        principalAmount: number;
        paidAmount: number;
        monthlyInstallment: number;
        interestRate?: number;
        dueDay?: number | null;
      }
    ) => {
      const name = patch.name.trim();
      if (!name) return;
      const principal = validateNonNegative(patch.principalAmount, 'principal');
      const paid = validateNonNegative(patch.paidAmount, 'paidAmount');
      const installment = validateNonNegative(
        patch.monthlyInstallment,
        'monthlyInstallment'
      );
      setState((prev) => ({
        ...prev,
        loans: (prev.loans ?? []).map((loan) =>
          loan.id === loanId
            ? {
                ...loan,
                name,
                lender: patch.lender.trim(),
                linkedHoldingId: patch.linkedHoldingId || null,
                principalAmount: principal,
                paidAmount: paid,
                monthlyInstallment: installment,
                interestRate:
                  patch.interestRate !== undefined &&
                  Number.isFinite(patch.interestRate)
                    ? Math.max(0, patch.interestRate)
                    : undefined,
                dueDay:
                  patch.dueDay && patch.dueDay >= 1
                    ? Math.floor(patch.dueDay)
                    : null,
              }
            : loan
        ),
      }));
      pushToast('Loan Updated', 'success', name);
    },
    [pushToast]
  );

  const deleteLoan = useCallback(
    (loanId: string) => {
      setState((prev) => ({
        ...prev,
        loans: (prev.loans ?? []).filter((l) => l.id !== loanId),
      }));
      pushToast('Loan Removed', 'info');
    },
    [pushToast]
  );

  const addLoanPayment = useCallback(
    (loanId: string, amount: number, note: string) => {
      const safeAmt = validateNonNegative(amount, 'payment');
      if (safeAmt <= 0) return;
      setState((prev) => ({
        ...prev,
        loans: (prev.loans ?? []).map((loan) => {
          if (loan.id !== loanId) return loan;
          const payment = {
            id: makeId('lp'),
            amount: safeAmt,
            note: note.trim(),
            paidDate: todayIsoLocal(),
          };
          return {
            ...loan,
            paidAmount: loan.paidAmount + safeAmt,
            payments: [payment, ...loan.payments],
          };
        }),
      }));
      pushToast('Loan Payment Logged', 'success');
    },
    [pushToast]
  );

  const deleteLoanPayment = useCallback(
    (loanId: string, paymentId: string) => {
      setState((prev) => ({
        ...prev,
        loans: (prev.loans ?? []).map((loan) => {
          if (loan.id !== loanId) return loan;
          const target = loan.payments.find((p) => p.id === paymentId);
          if (!target) return loan;
          return {
            ...loan,
            paidAmount: Math.max(0, loan.paidAmount - target.amount),
            payments: loan.payments.filter((p) => p.id !== paymentId),
          };
        }),
      }));
      pushToast('Payment Deleted', 'info');
    },
    [pushToast]
  );

  // Savings & Investment Holdings
  const addSavingsHolding = useCallback(
    (params: {
      name: string;
      institution: string;
      holdingType: HoldingType;
      currentAmount: number;
      interestRate?: number;
      maturityDate?: string | null;
      note?: string;
    }) => {
      const name = params.name.trim();
      if (!name) return;
      const amount = validateNonNegative(params.currentAmount, 'currentAmount');
      const holding: SavingsHolding = {
        id: makeId('hold'),
        name,
        institution: params.institution.trim(),
        holdingType: params.holdingType,
        currentAmount: amount,
        interestRate:
          params.interestRate !== undefined &&
          Number.isFinite(params.interestRate)
            ? Math.max(0, params.interestRate)
            : undefined,
        maturityDate: params.maturityDate?.trim() || null,
        note: params.note?.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        savingsHoldings: [
          holding,
          ...(prev.savingsHoldings ?? createDefaultSavingsHoldings()),
        ],
      }));
      pushToast('Investment Added', 'success', name);
    },
    [pushToast]
  );

  const updateSavingsHolding = useCallback(
    (
      holdingId: string,
      patch: {
        name: string;
        institution: string;
        holdingType: HoldingType;
        currentAmount: number;
        interestRate?: number;
        maturityDate?: string | null;
        note?: string;
      }
    ) => {
      const name = patch.name.trim();
      if (!name) return;
      const amount = validateNonNegative(patch.currentAmount, 'currentAmount');
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.map((h) =>
            h.id === holdingId
              ? {
                  ...h,
                  name,
                  institution: patch.institution.trim(),
                  holdingType: patch.holdingType,
                  currentAmount: amount,
                  interestRate:
                    patch.interestRate !== undefined &&
                    Number.isFinite(patch.interestRate)
                      ? Math.max(0, patch.interestRate)
                      : undefined,
                  maturityDate: patch.maturityDate?.trim() || null,
                  note: patch.note?.trim() || undefined,
                  updatedAt: new Date().toISOString(),
                }
              : h
          ),
        };
      });
      pushToast('Investment Updated', 'success', name);
    },
    [pushToast]
  );

  const deleteSavingsHolding = useCallback(
    (holdingId: string) => {
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.filter((h) => h.id !== holdingId),
          loans: (prev.loans ?? []).map((l) =>
            l.linkedHoldingId === holdingId
              ? { ...l, linkedHoldingId: null }
              : l
          ),
        };
      });
      pushToast('Investment Removed', 'info');
    },
    [pushToast]
  );

  const adjustSavingsHoldingAmount = useCallback(
    (
      holdingId: string,
      amount: number,
      kind: 'add' | 'withdraw',
      purpose?: string,
      depositId?: string | null
    ) => {
      const safeAmt = validateNonNegative(amount, 'amount');
      if (safeAmt <= 0) return;
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.map((h) => {
            if (h.id !== holdingId) return h;
            const nextAmount =
              kind === 'add'
                ? h.currentAmount + safeAmt
                : Math.max(0, h.currentAmount - safeAmt);
            const matchedDeposit =
              kind === 'withdraw' && depositId
                ? (h.deposits ?? []).find((d) => d.id === depositId)
                : undefined;
            const nextDeposits =
              kind === 'withdraw' && matchedDeposit
                ? (h.deposits ?? [])
                    .map((d) =>
                      d.id === matchedDeposit.id
                        ? { ...d, amount: Math.max(0, d.amount - safeAmt) }
                        : d
                    )
                    .filter((d) => d.amount > 0.005)
                : h.deposits;
            const nextWithdrawals =
              kind === 'withdraw'
                ? [
                    {
                      id: makeId('wd'),
                      amount: safeAmt,
                      purpose: purpose?.trim() || 'Withdrawal',
                      depositName: matchedDeposit?.name ?? h.name,
                      withdrawnDate: todayIsoLocal(),
                    },
                    ...(h.withdrawals ?? []),
                  ]
                : h.withdrawals;
            return {
              ...h,
              currentAmount: nextAmount,
              deposits: nextDeposits,
              withdrawals: nextWithdrawals,
              updatedAt: new Date().toISOString(),
            };
          }),
        };
      });
      pushToast(
        kind === 'add' ? 'Amount Added' : 'Withdrawal Recorded',
        kind === 'add' ? 'success' : 'info',
        kind === 'withdraw' ? purpose?.trim() || undefined : undefined
      );
    },
    [pushToast]
  );

  const deleteHoldingWithdrawal = useCallback(
    (holdingId: string, withdrawalId: string) => {
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.map((h) => {
            if (h.id !== holdingId) return h;
            const existing = h.withdrawals ?? [];
            const target = existing.find((w) => w.id === withdrawalId);
            if (!target) return h;
            return {
              ...h,
              currentAmount: h.currentAmount + target.amount,
              withdrawals: existing.filter((w) => w.id !== withdrawalId),
              updatedAt: new Date().toISOString(),
            };
          }),
        };
      });
      pushToast('Withdrawal Reversed', 'info');
    },
    [pushToast]
  );

  const addFixedDepositEntry = useCallback(
    (
      holdingId: string,
      entry: {
        name: string;
        amount: number;
        interestRate?: number;
        maturityDate?: string | null;
        note?: string;
      }
    ) => {
      const name = entry.name.trim();
      const safeAmt = validateNonNegative(entry.amount, 'amount');
      if (!name || safeAmt <= 0) return;
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.map((h) => {
            if (h.id !== holdingId) return h;
            const newEntry = {
              id: makeId('fd'),
              name,
              amount: safeAmt,
              interestRate:
                entry.interestRate !== undefined &&
                Number.isFinite(entry.interestRate)
                  ? Math.max(0, entry.interestRate)
                  : undefined,
              maturityDate: entry.maturityDate?.trim() || null,
              note: entry.note?.trim() || undefined,
              createdAt: new Date().toISOString(),
            };
            return {
              ...h,
              currentAmount: h.currentAmount + safeAmt,
              deposits: [newEntry, ...(h.deposits ?? [])],
              updatedAt: new Date().toISOString(),
            };
          }),
        };
      });
      pushToast('Deposit Added', 'success', name);
    },
    [pushToast]
  );

  const deleteFixedDepositEntry = useCallback(
    (holdingId: string, entryId: string) => {
      setState((prev) => {
        const list = prev.savingsHoldings ?? createDefaultSavingsHoldings();
        return {
          ...prev,
          savingsHoldings: list.map((h) => {
            if (h.id !== holdingId) return h;
            const existing = h.deposits ?? [];
            const target = existing.find((d) => d.id === entryId);
            if (!target) return h;
            return {
              ...h,
              currentAmount: Math.max(0, h.currentAmount - target.amount),
              deposits: existing.filter((d) => d.id !== entryId),
              updatedAt: new Date().toISOString(),
            };
          }),
        };
      });
      pushToast('Deposit Removed', 'info');
    },
    [pushToast]
  );

  // Credit Cards
  const addCreditCard = useCallback(
    (params: {
      name: string;
      bank: string;
      creditLimit: number;
      currentBalance: number;
      statementDay?: number | null;
      dueDay?: number | null;
      last4?: string;
    }) => {
      const name = params.name.trim();
      if (!name) return;
      const limit = validateNonNegative(params.creditLimit, 'creditLimit');
      const balance = validateNonNegative(
        params.currentBalance,
        'currentBalance'
      );
      const newCard: CreditCardItem = {
        id: makeId('cc'),
        name,
        bank: params.bank.trim(),
        creditLimit: limit,
        currentBalance: balance,
        statementDay:
          params.statementDay &&
          params.statementDay >= 1 &&
          params.statementDay <= 31
            ? Math.floor(params.statementDay)
            : null,
        dueDay:
          params.dueDay && params.dueDay >= 1 && params.dueDay <= 31
            ? Math.floor(params.dueDay)
            : null,
        last4: params.last4?.replace(/\D/g, '').slice(-4) || undefined,
        transactions: [],
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        creditCards: [newCard, ...(prev.creditCards ?? [])],
      }));
      pushToast('Credit Card Added', 'success', name);
    },
    [pushToast]
  );

  const updateCreditCard = useCallback(
    (
      cardId: string,
      patch: {
        name: string;
        bank: string;
        creditLimit: number;
        currentBalance: number;
        statementDay?: number | null;
        dueDay?: number | null;
        last4?: string;
      }
    ) => {
      const name = patch.name.trim();
      if (!name) return;
      const limit = validateNonNegative(patch.creditLimit, 'creditLimit');
      const balance = validateNonNegative(
        patch.currentBalance,
        'currentBalance'
      );
      setState((prev) => ({
        ...prev,
        creditCards: (prev.creditCards ?? []).map((c) =>
          c.id === cardId
            ? {
                ...c,
                name,
                bank: patch.bank.trim(),
                creditLimit: limit,
                currentBalance: balance,
                statementDay:
                  patch.statementDay &&
                  patch.statementDay >= 1 &&
                  patch.statementDay <= 31
                    ? Math.floor(patch.statementDay)
                    : null,
                dueDay:
                  patch.dueDay && patch.dueDay >= 1 && patch.dueDay <= 31
                    ? Math.floor(patch.dueDay)
                    : null,
                last4: patch.last4?.replace(/\D/g, '').slice(-4) || undefined,
              }
            : c
        ),
      }));
      pushToast('Credit Card Updated', 'success', name);
    },
    [pushToast]
  );

  const deleteCreditCard = useCallback(
    (cardId: string) => {
      setState((prev) => ({
        ...prev,
        creditCards: (prev.creditCards ?? []).filter((c) => c.id !== cardId),
      }));
      pushToast('Credit Card Removed', 'info');
    },
    [pushToast]
  );

  const addCreditCardTransaction = useCallback(
    (
      cardId: string,
      kind: 'spend' | 'payment' | 'claim',
      amount: number,
      note: string,
      minimumAmount?: number
    ) => {
      const safeAmt = validateNonNegative(amount, 'amount');
      if (safeAmt <= 0) return;
      const safeMin =
        minimumAmount !== undefined && Number.isFinite(minimumAmount)
          ? validateNonNegative(minimumAmount, 'minimumAmount')
          : undefined;
      setState((prev) => ({
        ...prev,
        creditCards: (prev.creditCards ?? []).map((c) => {
          if (c.id !== cardId) return c;
          const defaultLabel =
            kind === 'claim'
              ? 'Amount Claimed'
              : kind === 'spend'
                ? 'Card Spend'
                : 'Card Payment';
          const tx = {
            id: makeId('cctx'),
            kind,
            amount: safeAmt,
            minimumAmount: safeMin && safeMin > 0 ? safeMin : undefined,
            note: note.trim() || defaultLabel,
            date: todayIsoLocal(),
          };
          return {
            ...c,
            currentBalance:
              kind === 'payment'
                ? Math.max(0, c.currentBalance - safeAmt)
                : c.currentBalance + safeAmt,
            transactions: [tx, ...c.transactions],
          };
        }),
      }));
      pushToast(
        kind === 'claim'
          ? 'Amount Claimed'
          : kind === 'spend'
            ? 'Card Spend Logged'
            : 'Card Payment Logged',
        'success'
      );
    },
    [pushToast]
  );

  const deleteCreditCardTransaction = useCallback(
    (cardId: string, txId: string) => {
      setState((prev) => ({
        ...prev,
        creditCards: (prev.creditCards ?? []).map((c) => {
          if (c.id !== cardId) return c;
          const target = c.transactions.find((t) => t.id === txId);
          if (!target) return c;
          return {
            ...c,
            currentBalance:
              target.kind === 'payment'
                ? c.currentBalance + target.amount
                : Math.max(0, c.currentBalance - target.amount),
            transactions: c.transactions.filter((t) => t.id !== txId),
          };
        }),
      }));
      pushToast('Transaction Removed', 'info');
    },
    [pushToast]
  );

  // Next Month Budget Planner
  const updateNextMonthPlanMeta = useCallback(
    (patch: {
      expectedSalary?: number;
      expectedExtraIncome?: number;
      notes?: string;
    }) => {
      setState((prev) => {
        const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
        const current = prev.nextMonthPlan ?? buildPlanFromCycle(open);
        return {
          ...prev,
          nextMonthPlan: {
            ...current,
            expectedSalary:
              patch.expectedSalary !== undefined
                ? validateNonNegative(patch.expectedSalary, 'expectedSalary')
                : current.expectedSalary,
            expectedExtraIncome:
              patch.expectedExtraIncome !== undefined
                ? validateNonNegative(
                    patch.expectedExtraIncome,
                    'expectedExtraIncome'
                  )
                : current.expectedExtraIncome,
            notes: patch.notes !== undefined ? patch.notes : current.notes,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [buildPlanFromCycle]
  );

  const updateNextMonthCategoryTarget = useCallback(
    (categoryType: BudgetCategoryType, amount: number) => {
      const safeAmt = validateNonNegative(amount, 'categoryTarget');
      setState((prev) => {
        const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
        const current = prev.nextMonthPlan ?? buildPlanFromCycle(open);
        return {
          ...prev,
          nextMonthPlan: {
            ...current,
            categoryTargets: {
              ...current.categoryTargets,
              [categoryType]: safeAmt,
            },
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [buildPlanFromCycle]
  );

  const addNextMonthPlanItem = useCallback(
    (params: {
      categoryType: BudgetCategoryType;
      name: string;
      plannedAmount: number;
      note?: string;
    }) => {
      const name = params.name.trim();
      if (!name) return;
      const safeAmt = validateNonNegative(params.plannedAmount, 'plannedAmount');
      setState((prev) => {
        const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
        const current = prev.nextMonthPlan ?? buildPlanFromCycle(open);
        const newItem: PlannedBudgetItem = {
          id: makeId('plan'),
          categoryType: params.categoryType,
          name,
          plannedAmount: safeAmt,
          note: params.note?.trim() || undefined,
        };
        return {
          ...prev,
          nextMonthPlan: {
            ...current,
            items: [...current.items, newItem],
            updatedAt: new Date().toISOString(),
          },
        };
      });
      pushToast('Planned Item Added', 'success', name);
    },
    [buildPlanFromCycle, pushToast]
  );

  const updateNextMonthPlanItem = useCallback(
    (
      itemId: string,
      patch: { name?: string; plannedAmount?: number; note?: string }
    ) => {
      setState((prev) => {
        const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
        const current = prev.nextMonthPlan ?? buildPlanFromCycle(open);
        return {
          ...prev,
          nextMonthPlan: {
            ...current,
            items: current.items.map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    name:
                      patch.name !== undefined && patch.name.trim()
                        ? patch.name.trim()
                        : item.name,
                    plannedAmount:
                      patch.plannedAmount !== undefined
                        ? validateNonNegative(
                            patch.plannedAmount,
                            'plannedAmount'
                          )
                        : item.plannedAmount,
                    note:
                      patch.note !== undefined
                        ? patch.note.trim() || undefined
                        : item.note,
                  }
                : item
            ),
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [buildPlanFromCycle]
  );

  const deleteNextMonthPlanItem = useCallback(
    (itemId: string) => {
      setState((prev) => {
        const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
        const current = prev.nextMonthPlan ?? buildPlanFromCycle(open);
        return {
          ...prev,
          nextMonthPlan: {
            ...current,
            items: current.items.filter((i) => i.id !== itemId),
            updatedAt: new Date().toISOString(),
          },
        };
      });
      pushToast('Planned Item Removed', 'info');
    },
    [buildPlanFromCycle, pushToast]
  );

  const copyCurrentCycleToNextMonthPlan = useCallback(() => {
    setState((prev) => {
      const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
      return {
        ...prev,
        nextMonthPlan: buildPlanFromCycle(open),
      };
    });
    pushToast('Copied Current Month Budget', 'info');
  }, [buildPlanFromCycle, pushToast]);

  const applyNextMonthPlanToDefaults = useCallback(() => {
    setState((prev) => {
      const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
      const plan = prev.nextMonthPlan ?? buildPlanFromCycle(open);
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          defaultSalary: plan.expectedSalary,
        },
        defaultCategories: prev.defaultCategories.map((dc) => ({
          ...dc,
          defaultAllocated: plan.categoryTargets[dc.categoryType],
        })),
      };
    });
    pushToast(
      'Saved as Next Cycle Defaults',
      'success',
      'Your planned salary and category targets will be used for the next cycle.'
    );
  }, [buildPlanFromCycle, pushToast]);

  const applyNextMonthPlanToBudget = useCallback(() => {
    setState((prev) => {
      const open = prev.cycles.find((c) => !c.isClosed) ?? prev.cycles[0];
      if (!open) return prev;
      const plan = prev.nextMonthPlan ?? buildPlanFromCycle(open);

      const updatedCycles = prev.cycles.map((cycle) => {
        if (cycle.id !== open.id) return cycle;

        const catIdByType = new Map<BudgetCategoryType, string>();
        const updatedCategories = cycle.categories.map((cat) => {
          catIdByType.set(cat.categoryType, cat.id);
          return {
            ...cat,
            allocatedAmount: plan.categoryTargets[cat.categoryType],
          };
        });

        // Update existing top-level subsections by name+category, or append new ones
        const nextSubsections = [...cycle.subsections];
        for (const item of plan.items) {
          const catId = catIdByType.get(item.categoryType);
          if (!catId) continue;
          const existingIdx = nextSubsections.findIndex(
            (s) =>
              s.categoryId === catId &&
              s.parentId === null &&
              s.name.trim().toLowerCase() === item.name.trim().toLowerCase()
          );
          if (existingIdx >= 0) {
            nextSubsections[existingIdx] = {
              ...nextSubsections[existingIdx],
              allocatedAmount: item.plannedAmount,
            };
          } else {
            const siblingCount = nextSubsections.filter(
              (s) => s.categoryId === catId && s.parentId === null
            ).length;
            nextSubsections.push({
              id: makeId('sub'),
              categoryId: catId,
              parentId: null,
              name: item.name.trim(),
              allocatedAmount: item.plannedAmount,
              actualAmount: 0,
              isFoodLinked: false,
              sortOrder: siblingCount,
              entries: [],
            });
          }
        }

        const nextSupplementary =
          plan.expectedExtraIncome > 0
            ? [
                {
                  id: makeId('inc'),
                  label: 'Planned Extra Income',
                  amount: plan.expectedExtraIncome,
                  createdAt: new Date().toISOString(),
                },
              ]
            : [];

        return {
          ...cycle,
          salaryAmount: plan.expectedSalary,
          supplementaryIncomes: nextSupplementary,
          categories: updatedCategories,
          subsections: nextSubsections,
        };
      });

      return {
        ...prev,
        cycles: updatedCycles,
        preferences: {
          ...prev.preferences,
          defaultSalary: plan.expectedSalary,
        },
        defaultCategories: prev.defaultCategories.map((dc) => ({
          ...dc,
          defaultAllocated: plan.categoryTargets[dc.categoryType],
        })),
      };
    });
    pushToast(
      'Plan Applied to Budget',
      'success',
      'Your next month plan is now active in the Budget tab.'
    );
  }, [buildPlanFromCycle, pushToast]);

  const value = useMemo<BudgetStoreContextValue>(
    () => ({
      hydrated,
      state,
      activeCycle,
      archivedCycles,
      loans,
      savingsHoldings,
      creditCards,
      nextMonthPlan,
      isUnlocked,
      toasts,
      dismissToast,
      unlockWithPin,
      lockAppNow,
      updateSalary,
      updateSalaryDate,
      addSupplementaryIncome,
      updateSupplementaryIncome,
      deleteSupplementaryIncome,
      resetIncome,
      applyStartDayToCurrentCycle,
      scheduleStartDayForNextCycle,
      closeActiveCycleAndStartNext,
      updateCategoryAllocation,
      updateSubsectionValues,
      addSubsection,
      renameSubsection,
      deleteSubsection,
      addSubsectionEntry,
      deleteSubsectionEntry,
      saveShortfallReason,
      createMealMode,
      deleteMealMode,
      updateTemplateCell,
      assignWeekMode,
      setWeekMealOverride,
      clearWeekMealOverride,
      addLoan,
      updateLoan,
      deleteLoan,
      addLoanPayment,
      deleteLoanPayment,
      addSavingsHolding,
      updateSavingsHolding,
      deleteSavingsHolding,
      adjustSavingsHoldingAmount,
      deleteHoldingWithdrawal,
      addFixedDepositEntry,
      deleteFixedDepositEntry,
      addCreditCard,
      updateCreditCard,
      deleteCreditCard,
      addCreditCardTransaction,
      deleteCreditCardTransaction,
      updateNextMonthPlanMeta,
      updateNextMonthCategoryTarget,
      addNextMonthPlanItem,
      updateNextMonthPlanItem,
      deleteNextMonthPlanItem,
      copyCurrentCycleToNextMonthPlan,
      applyNextMonthPlanToDefaults,
      applyNextMonthPlanToBudget,
      setCurrencyFormat,
      setMealSyncTarget,
      setTheme,
      setDefaultSalary,
      updateDefaultCategoryTemplate,
      setNotificationPref,
      setAppPin,
      setAppLockEnabled,
      restoreFromBackup,
    }),
    [
      hydrated,
      state,
      activeCycle,
      archivedCycles,
      loans,
      savingsHoldings,
      creditCards,
      nextMonthPlan,
      isUnlocked,
      toasts,
      dismissToast,
      unlockWithPin,
      lockAppNow,
      updateSalary,
      updateSalaryDate,
      addSupplementaryIncome,
      updateSupplementaryIncome,
      deleteSupplementaryIncome,
      resetIncome,
      applyStartDayToCurrentCycle,
      scheduleStartDayForNextCycle,
      closeActiveCycleAndStartNext,
      updateCategoryAllocation,
      updateSubsectionValues,
      addSubsection,
      renameSubsection,
      deleteSubsection,
      addSubsectionEntry,
      deleteSubsectionEntry,
      saveShortfallReason,
      createMealMode,
      deleteMealMode,
      updateTemplateCell,
      assignWeekMode,
      setWeekMealOverride,
      clearWeekMealOverride,
      addLoan,
      updateLoan,
      deleteLoan,
      addLoanPayment,
      deleteLoanPayment,
      addSavingsHolding,
      updateSavingsHolding,
      deleteSavingsHolding,
      adjustSavingsHoldingAmount,
      deleteHoldingWithdrawal,
      addFixedDepositEntry,
      deleteFixedDepositEntry,
      addCreditCard,
      updateCreditCard,
      deleteCreditCard,
      addCreditCardTransaction,
      deleteCreditCardTransaction,
      updateNextMonthPlanMeta,
      updateNextMonthCategoryTarget,
      addNextMonthPlanItem,
      updateNextMonthPlanItem,
      deleteNextMonthPlanItem,
      copyCurrentCycleToNextMonthPlan,
      applyNextMonthPlanToDefaults,
      applyNextMonthPlanToBudget,
      setCurrencyFormat,
      setMealSyncTarget,
      setTheme,
      setDefaultSalary,
      updateDefaultCategoryTemplate,
      setNotificationPref,
      setAppPin,
      setAppLockEnabled,
      restoreFromBackup,
    ]
  );

  return (
    <BudgetStoreContext.Provider value={value}>
      {children}
    </BudgetStoreContext.Provider>
  );
}

export function useBudgetStore(): BudgetStoreContextValue {
  const ctx = useContext(BudgetStoreContext);
  if (!ctx) {
    throw new Error('useBudgetStore must be used inside BudgetStoreProvider');
  }
  return ctx;
}
