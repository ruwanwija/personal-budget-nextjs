'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Info,
  Plus,
  Save,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import {
  formatCurrency,
  formatPercent,
  parseNonNegativeNumber,
  sanitizeNonNegativeNumericInput,
} from '@/domain/currencyFormatter';
import {
  computeCycleProgress,
  formatPrettyDate,
  nextCycleAfter,
  todayIsoLocal,
} from '@/domain/cycleDateCalculator';
import { BudgetCategoryType, PlannedBudgetItem } from '@/domain/types';
import { useBudgetStore } from '@/store/budgetStore';

const CATEGORY_META: Array<{
  type: BudgetCategoryType;
  label: string;
  bankLabel: string;
  badgeClass: string;
  barClass: string;
}> = [
  {
    type: 'savings',
    label: 'Savings and Investments',
    bankLabel: 'Softlogic Investment (Mutual & Income Funds)',
    badgeClass:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    barClass: 'bg-emerald-600',
  },
  {
    type: 'wants',
    label: 'Wants',
    bankLabel: 'BOC Bank (Primary Bank)',
    badgeClass:
      'bg-[#DBEAFE] text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200',
    barClass: 'bg-[#1E64C8]',
  },
  {
    type: 'needs',
    label: 'Needs',
    bankLabel: 'Sampath Bank',
    badgeClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    barClass: 'bg-amber-500',
  },
];

export default function NextMonthPlannerPage() {
  const {
    state,
    activeCycle,
    nextMonthPlan,
    updateNextMonthPlanMeta,
    updateNextMonthCategoryTarget,
    addNextMonthPlanItem,
    updateNextMonthPlanItem,
    deleteNextMonthPlanItem,
    applyNextMonthPlanToDefaults,
  } = useBudgetStore();

  const currency = state.preferences.currencyFormat;

  const currentCycleProgress = useMemo(
    () => computeCycleProgress(activeCycle, todayIsoLocal()),
    [activeCycle]
  );

  const nextWindow = useMemo(
    () =>
      nextCycleAfter(
        activeCycle,
        state.preferences.pendingNextCycleStartDay ??
          state.preferences.cycleStartDay
      ),
    [
      activeCycle,
      state.preferences.pendingNextCycleStartDay,
      state.preferences.cycleStartDay,
    ]
  );

  // Expanded sections (default collapsed to keep the page tidy)
  const [expandedSections, setExpandedSections] = useState<
    Record<BudgetCategoryType, boolean>
  >({
    savings: false,
    wants: false,
    needs: false,
  });

  // Income inputs
  const [salaryFocused, setSalaryFocused] = useState(false);
  const [salaryStr, setSalaryStr] = useState('');
  const [extraFocused, setExtraFocused] = useState(false);
  const [extraStr, setExtraStr] = useState('');

  // Edit category target modal
  const [editTargetModal, setEditTargetModal] =
    useState<BudgetCategoryType | null>(null);
  const [targetAmountInput, setTargetAmountInput] = useState('');

  // Add / Edit planned item modal
  const [itemModal, setItemModal] = useState<
    | { mode: 'add'; categoryType: BudgetCategoryType }
    | { mode: 'edit'; item: PlannedBudgetItem }
    | null
  >(null);
  const [itemNameInput, setItemNameInput] = useState('');
  const [itemAmountInput, setItemAmountInput] = useState('');
  const [itemNoteInput, setItemNoteInput] = useState('');

  // Quick Additional Cost form
  const [addCostPurpose, setAddCostPurpose] = useState('');
  const [addCostAmount, setAddCostAmount] = useState('');
  const [addCostCategory, setAddCostCategory] =
    useState<BudgetCategoryType>('wants');

  const additionalCosts = useMemo(
    () => nextMonthPlan.items.filter((i) => i.note === 'Additional cost'),
    [nextMonthPlan.items]
  );
  const additionalCostsTotal = useMemo(
    () => additionalCosts.reduce((s, i) => s + i.plannedAmount, 0),
    [additionalCosts]
  );

  const expectedTotalIncome =
    nextMonthPlan.expectedSalary + nextMonthPlan.expectedExtraIncome;

  const totalCategoryPlanned =
    nextMonthPlan.categoryTargets.savings +
    nextMonthPlan.categoryTargets.wants +
    nextMonthPlan.categoryTargets.needs;

  const unallocatedBalance = expectedTotalIncome - totalCategoryPlanned;
  const isOverAllocated = unallocatedBalance < -0.01;
  const hasUnallocated = unallocatedBalance > 0.01;

  const allExpanded = CATEGORY_META.every((c) => expandedSections[c.type]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Next Month Budget Planner
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upcoming Cycle: {formatPrettyDate(nextWindow.startDate)} –{' '}
            {formatPrettyDate(nextWindow.endDate)} • Plan your expected income,
            category targets, and upcoming expenses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-[#DBEAFE]/60 px-3 py-2 text-xs font-semibold text-[#0F3D7A] dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <Clock className="h-3.5 w-3.5" />
            Auto-applies after {formatPrettyDate(activeCycle.endDate)} (
            {currentCycleProgress.daysLeft}d left)
          </span>
          <button
            type="button"
            onClick={applyNextMonthPlanToDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
          >
            <Save className="h-3.5 w-3.5" />
            Save Defaults
          </button>
        </div>
      </div>

      {/* Expected Income Hero Card */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100">
              <CalendarPlus className="h-3.5 w-3.5" />
              Next Cycle: {formatPrettyDate(nextWindow.startDate)} –{' '}
              {formatPrettyDate(nextWindow.endDate)}
            </div>
            <div className="tabular-nums mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {formatCurrency(expectedTotalIncome, currency)}
            </div>
            <p className="mt-1 text-xs text-blue-100">
              Expected Total Monthly Income for Next Month
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2.5 sm:w-auto sm:grid-cols-2">
            <label className="rounded-2xl bg-white/15 px-3.5 py-2.5 backdrop-blur-xs">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                Expected Salary
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={
                  salaryFocused
                    ? salaryStr
                    : String(nextMonthPlan.expectedSalary)
                }
                onFocus={() => {
                  setSalaryFocused(true);
                  setSalaryStr(
                    nextMonthPlan.expectedSalary === 0
                      ? ''
                      : String(nextMonthPlan.expectedSalary)
                  );
                }}
                onBlur={() => setSalaryFocused(false)}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean === null) return;
                  setSalaryStr(clean);
                  updateNextMonthPlanMeta({
                    expectedSalary: parseNonNegativeNumber(clean),
                  });
                }}
                className="tabular-nums mt-1 w-full rounded-lg bg-white/20 px-2.5 py-1 text-sm font-extrabold text-white placeholder-blue-200 focus:bg-white/30 focus:outline-none sm:w-36"
              />
            </label>

            <label className="rounded-2xl bg-white/15 px-3.5 py-2.5 backdrop-blur-xs">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                Expected Extra Income
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={
                  extraFocused
                    ? extraStr
                    : String(nextMonthPlan.expectedExtraIncome)
                }
                onFocus={() => {
                  setExtraFocused(true);
                  setExtraStr(
                    nextMonthPlan.expectedExtraIncome === 0
                      ? ''
                      : String(nextMonthPlan.expectedExtraIncome)
                  );
                }}
                onBlur={() => setExtraFocused(false)}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean === null) return;
                  setExtraStr(clean);
                  updateNextMonthPlanMeta({
                    expectedExtraIncome: parseNonNegativeNumber(clean),
                  });
                }}
                className="tabular-nums mt-1 w-full rounded-lg bg-white/20 px-2.5 py-1 text-sm font-extrabold text-white placeholder-blue-200 focus:bg-white/30 focus:outline-none sm:w-36"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Allocation Guardrail Banner */}
      <div
        className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
          isOverAllocated
            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
            : hasUnallocated
              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
        }`}
      >
        {isOverAllocated ? (
          <AlertCircle className="h-5 w-5 shrink-0" />
        ) : hasUnallocated ? (
          <Info className="h-5 w-5 shrink-0" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0" />
        )}
        <span>
          {isOverAllocated
            ? `Planned category targets exceed expected income by ${formatCurrency(
                Math.abs(unallocatedBalance),
                currency
              )}`
            : hasUnallocated
              ? `Unallocated balance remaining for next month: ${formatCurrency(
                  unallocatedBalance,
                  currency
                )}`
              : `100% of ${formatCurrency(
                  expectedTotalIncome,
                  currency
                )} expected next month income allocated`}
        </span>
      </div>

      {/* Category & Bank Transfer Preview Cards */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {CATEGORY_META.map((cat) => {
          const target = nextMonthPlan.categoryTargets[cat.type];
          const items = nextMonthPlan.items.filter(
            (i) => i.categoryType === cat.type
          );
          const itemsSum = items.reduce((s, i) => s + i.plannedAmount, 0);
          const share =
            expectedTotalIncome > 0 ? target / expectedTotalIncome : 0;
          const pct =
            target > 0 ? Math.min(100, Math.max(0, (itemsSum / target) * 100)) : 0;
          const overTarget = itemsSum > target + 0.01;

          return (
            <div
              key={cat.type}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {cat.label}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {cat.bankLabel}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cat.badgeClass}`}
                >
                  {formatPercent(share)}
                </span>
              </div>

              <div className="tabular-nums mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(target, currency)}
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    overTarget ? 'bg-red-600' : cat.barClass
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  Items: {formatCurrency(itemsSum, currency)}
                </span>
                <span
                  className={`tabular-nums font-bold ${
                    overTarget
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(target - itemsSum, currency, {
                    showPlusSign: true,
                  })}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Additional Costs for Next Month */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Additional Costs for Next Month
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add any one-off or extra expected expenses — they automatically
              count under the chosen category.
            </p>
          </div>
          {additionalCostsTotal > 0 && (
            <span className="tabular-nums rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Total: {formatCurrency(additionalCostsTotal, currency)}
            </span>
          )}
        </div>

        <form
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
          onSubmit={(e) => {
            e.preventDefault();
            const amt = parseNonNegativeNumber(addCostAmount);
            if (!addCostPurpose.trim() || amt <= 0) return;
            addNextMonthPlanItem({
              categoryType: addCostCategory,
              name: addCostPurpose.trim(),
              plannedAmount: amt,
              note: 'Additional cost',
            });
            setAddCostPurpose('');
            setAddCostAmount('');
          }}
        >
          <div className="sm:col-span-5">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Purpose
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Car service, Birthday gift, Exam fee"
              value={addCostPurpose}
              onChange={(e) => setAddCostPurpose(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Amount
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder="e.g., 5000"
              value={addCostAmount}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean !== null) setAddCostAmount(clean);
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Category
            </label>
            <select
              value={addCostCategory}
              onChange={(e) =>
                setAddCostCategory(e.target.value as BudgetCategoryType)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {CATEGORY_META.map((c) => (
                <option key={c.type} value={c.type}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3 py-2 text-xs font-bold text-white hover:bg-[#1E64C8]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Cost
            </button>
          </div>
        </form>

        {additionalCosts.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {additionalCosts.map((cost) => {
              const meta = CATEGORY_META.find(
                (c) => c.type === cost.categoryType
              );
              return (
                <li
                  key={cost.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {cost.name}
                    </span>
                    {meta && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(cost.plannedAmount, currency)}
                    </span>
                    <button
                      type="button"
                      title="Remove additional cost"
                      onClick={() => deleteNextMonthPlanItem(cost.id)}
                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Collapsible Planned Sections */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Planned Category Breakdown
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !allExpanded;
              setExpandedSections({
                savings: next,
                wants: next,
                needs: next,
              });
            }}
            className="text-xs font-semibold text-[#1E64C8] hover:underline dark:text-blue-300"
          >
            {allExpanded ? 'Collapse All Sections' : 'Expand All Sections'}
          </button>
        </div>

        {CATEGORY_META.map((cat) => {
          const isOpen = expandedSections[cat.type];
          const target = nextMonthPlan.categoryTargets[cat.type];
          const items = nextMonthPlan.items.filter(
            (i) => i.categoryType === cat.type
          );
          const itemsSum = items.reduce((s, i) => s + i.plannedAmount, 0);
          const diff = target - itemsSum;

          return (
            <section
              key={cat.type}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div
                className={`bg-[#0F3D7A]/[0.04] p-4 dark:bg-blue-950/20 ${
                  isOpen ? 'border-b border-slate-200 dark:border-slate-800' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        [cat.type]: !isOpen,
                      }))
                    }
                    className="flex items-start gap-2 text-left"
                  >
                    <span className="mt-0.5 text-slate-500 dark:text-slate-400">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {cat.label}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {cat.bankLabel} • {items.length}{' '}
                        {items.length === 1 ? 'planned item' : 'planned items'}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditTargetModal(cat.type);
                        setTargetAmountInput(String(target));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Target
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setItemNameInput('');
                        setItemAmountInput('');
                        setItemNoteInput('');
                        setItemModal({ mode: 'add', categoryType: cat.type });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F3D7A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E64C8]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Category Target
                    </div>
                    <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(target, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Planned Items Sum
                    </div>
                    <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(itemsSum, currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Remaining
                    </div>
                    <span
                      className={`tabular-nums inline-block rounded-lg px-2.5 py-0.5 text-sm font-bold ${
                        diff < 0
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                      }`}
                    >
                      {formatCurrency(diff, currency, { showPlusSign: true })}
                    </span>
                  </div>
                </div>
              </div>

              {isOpen && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                      No planned items yet. Click <strong>Add Item</strong> to
                      plan expenses for {cat.label}.
                    </div>
                  ) : (
                    items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {item.name}
                          </div>
                          {item.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.note}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(item.plannedAmount, currency)}
                          </span>
                          <button
                            type="button"
                            title="Edit planned item"
                            onClick={() => {
                              setItemNameInput(item.name);
                              setItemAmountInput(String(item.plannedAmount));
                              setItemNoteInput(item.note ?? '');
                              setItemModal({ mode: 'edit', item });
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete planned item"
                            onClick={() => deleteNextMonthPlanItem(item.id)}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Planning Notes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-[#0F3D7A] dark:text-blue-300" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Next Month Notes &amp; Reminders
          </h2>
        </div>
        <textarea
          rows={3}
          placeholder="Add reminders for next month (upcoming bills, renewals, FD maturity, travel, gifts)..."
          value={nextMonthPlan.notes}
          onChange={(e) => updateNextMonthPlanMeta({ notes: e.target.value })}
          className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      </section>

      {/* Edit Category Target Modal */}
      <Modal
        open={Boolean(editTargetModal)}
        onClose={() => setEditTargetModal(null)}
        title={`Edit ${
          CATEGORY_META.find((c) => c.type === editTargetModal)?.label ?? ''
        } Target`}
        subtitle="Set your planned budget allocation for next month."
      >
        {editTargetModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              updateNextMonthCategoryTarget(
                editTargetModal,
                parseNonNegativeNumber(targetAmountInput)
              );
              setEditTargetModal(null);
            }}
          >
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={targetAmountInput}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean !== null) setTargetAmountInput(clean);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTargetModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                Save Target
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add / Edit Planned Item Modal */}
      <Modal
        open={Boolean(itemModal)}
        onClose={() => setItemModal(null)}
        title={
          itemModal?.mode === 'edit'
            ? 'Edit Planned Item'
            : 'Add Planned Item'
        }
      >
        {itemModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!itemNameInput.trim()) return;
              const amt = parseNonNegativeNumber(itemAmountInput);
              if (itemModal.mode === 'edit') {
                updateNextMonthPlanItem(itemModal.item.id, {
                  name: itemNameInput.trim(),
                  plannedAmount: amt,
                  note: itemNoteInput.trim(),
                });
              } else {
                addNextMonthPlanItem({
                  categoryType: itemModal.categoryType,
                  name: itemNameInput.trim(),
                  plannedAmount: amt,
                  note: itemNoteInput.trim() || undefined,
                });
              }
              setItemModal(null);
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Item Name
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g., Electricity Bill, New Shoes, Exam Fee"
                value={itemNameInput}
                onChange={(e) => setItemNameInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Planned Amount
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="e.g., 5000"
                value={itemAmountInput}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean !== null) setItemAmountInput(clean);
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Note (optional)
              </label>
              <input
                type="text"
                placeholder="e.g., Due 10th of next month"
                value={itemNoteInput}
                onChange={(e) => setItemNoteInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setItemModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                {itemModal.mode === 'edit' ? 'Save Changes' : 'Add Item'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
