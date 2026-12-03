'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  History as HistoryIcon,
  PieChart as PieChartIcon,
} from 'lucide-react';
import {
  CHART_PALETTE,
  ExpectedVsActualBarChart,
  GroupedBarItem,
  InteractivePieChart,
  PieSliceItem,
  SubsectionComparisonBars,
} from '@/components/BudgetCharts';
import { HistoryReportsPanel } from '@/components/HistoryReportsPanel';
import { formatCurrency, formatPercent } from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import { BudgetCategoryType } from '@/domain/types';
import { computeCategorySummaries } from '@/domain/varianceCalculator';
import { useBudgetStore } from '@/store/budgetStore';

type AnalyticsSubTab = 'charts' | 'history';
type PieBreakdownMode = 'categories' | 'subsections';
type CategoryFilter = 'all' | BudgetCategoryType;

export default function AnalyticsPage() {
  const { state, activeCycle, archivedCycles } = useBudgetStore();
  const currency = state.preferences.currencyFormat;

  const allCycles = useMemo(
    () => [activeCycle, ...archivedCycles],
    [activeCycle, archivedCycles]
  );

  const [activeSubTab, setActiveSubTab] = useState<AnalyticsSubTab>('charts');
  const [selectedCycleId, setSelectedCycleId] = useState<string>(activeCycle.id);
  const [pieMode, setPieMode] = useState<PieBreakdownMode>('categories');
  const [subFilter, setSubFilter] = useState<CategoryFilter>('all');

  const cycle =
    allCycles.find((c) => c.id === selectedCycleId) ?? activeCycle;

  const suppTotal = useMemo(
    () => cycle.supplementaryIncomes.reduce((s, i) => s + i.amount, 0),
    [cycle.supplementaryIncomes]
  );
  const totalIncome = cycle.salaryAmount + suppTotal;

  const categories = useMemo(
    () =>
      computeCategorySummaries(cycle.categories, cycle.subsections, totalIncome),
    [cycle.categories, cycle.subsections, totalIncome]
  );

  const totalExpected = categories.reduce((s, c) => s + c.allocatedAmount, 0);
  const totalReal = categories.reduce((s, c) => s + c.actualTotal, 0);
  const netVariance = totalExpected - totalReal;
  const utilization = totalExpected > 0 ? totalReal / totalExpected : 0;

  // Bar Chart 1: Primary Categories Expected vs Real
  const categoryBarItems: GroupedBarItem[] = useMemo(
    () =>
      categories.map((cat) => ({
        id: cat.id,
        label: cat.name,
        expected: cat.allocatedAmount,
        actual: cat.actualTotal,
        isSavings: cat.type === 'savings',
      })),
    [categories]
  );

  // Pie Charts: Expected vs Real Distribution (by Category or Subsection)
  const { expectedPieSlices, realPieSlices } = useMemo(() => {
    if (pieMode === 'categories') {
      const exp: PieSliceItem[] = categories.map((cat, idx) => ({
        id: cat.id,
        label: cat.name,
        value: cat.allocatedAmount,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));
      const real: PieSliceItem[] = categories.map((cat, idx) => ({
        id: cat.id,
        label: cat.name,
        value: cat.actualTotal,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));
      return { expectedPieSlices: exp, realPieSlices: real };
    }

    const flatSubs = categories.flatMap((cat) =>
      cat.subsections.map((node) => ({
        id: node.item.id,
        label: node.item.name,
        expected: node.effectiveAllocated,
        actual: node.effectiveActual,
      }))
    );

    const exp: PieSliceItem[] = [...flatSubs]
      .sort((a, b) => b.expected - a.expected)
      .map((s, idx) => ({
        id: s.id,
        label: s.label,
        value: s.expected,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));

    const real: PieSliceItem[] = [...flatSubs]
      .sort((a, b) => b.actual - a.actual)
      .map((s, idx) => ({
        id: s.id,
        label: s.label,
        value: s.actual,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));

    return { expectedPieSlices: exp, realPieSlices: real };
  }, [categories, pieMode]);

  // Horizontal Bar Chart 2: Subsections Expected vs Real
  const subsectionBarItems: GroupedBarItem[] = useMemo(() => {
    return categories
      .filter((cat) => subFilter === 'all' || cat.type === subFilter)
      .flatMap((cat) =>
        cat.subsections.map((node) => ({
          id: node.item.id,
          label:
            subFilter === 'all'
              ? `${node.item.name} (${cat.name})`
              : node.item.name,
          expected: node.effectiveAllocated,
          actual: node.effectiveActual,
          isSavings: cat.type === 'savings',
        }))
      );
  }, [categories, subFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Cycle Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Charts &amp; History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visual comparison of expected budget vs. real expenses, archived
            cycles, and PDF/CSV reports
          </p>
        </div>

        {activeSubTab === 'charts' && (
          <select
            value={cycle.id}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            aria-label="Select budget cycle"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {allCycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.isClosed ? 'Archive: ' : 'Active: '}
                {formatPrettyDate(c.startDate)} – {formatPrettyDate(c.endDate)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Sub-Tab Switcher: Visual Charts | History & Reports */}
      <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveSubTab('charts')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'charts'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Visual Charts
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'history'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <HistoryIcon className="h-4 w-4" />
          History &amp; Reports
          {archivedCycles.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                activeSubTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#DBEAFE] text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200'
              }`}
            >
              {archivedCycles.length}
            </span>
          )}
        </button>
      </div>

      {activeSubTab === 'history' ? (
        <HistoryReportsPanel />
      ) : (
        <>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Expected Budget
          </div>
          <div className="tabular-nums mt-1 text-xl font-extrabold text-[#0F3D7A] dark:text-blue-300">
            {formatCurrency(totalExpected, currency)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Real Expenses
          </div>
          <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
            {formatCurrency(totalReal, currency)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Budget Used
          </div>
          <div className="tabular-nums mt-1 text-xl font-extrabold text-[#1E64C8] dark:text-blue-300">
            {formatPercent(utilization)}
          </div>
        </div>
        <div
          className={`rounded-2xl border p-4 shadow-xs ${
            netVariance < 0
              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
            Net Variance
          </div>
          <div className="tabular-nums mt-1 text-xl font-extrabold">
            {formatCurrency(netVariance, currency, { showPlusSign: true })}
          </div>
        </div>
      </section>

      {/* Bar Graph: Expected vs Real by Primary Category */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#0F3D7A] dark:text-blue-400" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Expected Budget vs. Real Expenses (Bar Graph)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hover or tap any category column to inspect exact values and
              variance
            </p>
          </div>
        </div>
        <ExpectedVsActualBarChart
          items={categoryBarItems}
          currency={currency}
        />
      </section>

      {/* Pie Charts Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PieChartIcon className="h-5 w-5 text-[#0F3D7A] dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Distribution Pie Charts
            </h2>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setPieMode('categories')}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                pieMode === 'categories'
                  ? 'bg-[#0F3D7A] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              By Category
            </button>
            <button
              type="button"
              onClick={() => setPieMode('subsections')}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                pieMode === 'subsections'
                  ? 'bg-[#0F3D7A] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              By Subsection
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InteractivePieChart
            title="Expected Budget Share"
            subtitle={
              pieMode === 'categories'
                ? 'Planned allocation across Savings, Wants, and Needs'
                : 'Planned allocation across individual subsections'
            }
            slices={expectedPieSlices}
            currency={currency}
            emptyMessage="Set allocated budgets in the Budget tab to visualize your expected split."
          />
          <InteractivePieChart
            title="Real Expenses Share"
            subtitle={
              pieMode === 'categories'
                ? 'Actual spending distribution across categories'
                : 'Actual spending distribution across subsections'
            }
            slices={realPieSlices}
            currency={currency}
            emptyMessage="Record actual expenses in Dashboard, Budget, or Meals to see real spending distribution."
          />
        </div>
      </section>

      {/* Horizontal Subsection Expected vs Real Bar Graph */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Subsection Breakdown (Expected vs. Real)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compare every budget item side-by-side (nested groups auto-rolled
              up)
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['savings', 'Savings'],
                ['wants', 'Wants'],
                ['needs', 'Needs'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubFilter(key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  subFilter === key
                    ? 'bg-[#0F3D7A] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <SubsectionComparisonBars
          items={subsectionBarItems}
          currency={currency}
        />
      </section>
        </>
      )}
    </div>
  );
}
