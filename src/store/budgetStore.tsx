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
  createInitialSeedState,
  makeId,
} from '@/data/seedData';
import { formatCurrency } from '@/domain/currencyFormatter';
import {
  activeCycleForDate,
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
  CurrencyFormatStyle,
  MealMode,
  MealSlot,
  MealSyncTarget,
  PersistedBudgetState,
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
          setState(parsed);
          if (parsed.preferences.appLockEnabled && parsed.preferences.pinHash) {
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

  const value = useMemo<BudgetStoreContextValue>(
    () => ({
      hydrated,
      state,
      activeCycle,
      archivedCycles,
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
