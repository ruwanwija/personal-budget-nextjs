'use client';

import React, { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { BudgetBreakdownView } from '@/components/BudgetBreakdownView';
import { formatCurrency, formatPercent } from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import { BudgetCategoryType } from '@/domain/types';
import { computeCategorySummaries } from '@/domain/varianceCalculator';
import { useBudgetStore } from '@/store/budgetStore';

const VALID_CATEGORIES: BudgetCategoryType[] = ['savings', 'wants', 'needs'];

function BudgetPageContent() {
  const { state, activeCycle } = useBudgetStore();
  const currency = state.preferences.currencyFormat;
  const searchParams = useSearchParams();
  const rawCat = searchParams.get('category');
  const selectedCategory: BudgetCategoryType | null =
    rawCat && VALID_CATEGORIES.includes(rawCat as BudgetCategoryType)
      ? (rawCat as BudgetCategoryType)
      : null;

  const suppTotal = useMemo(
    () => activeCycle.supplementaryIncomes.reduce((s, i) => s + i.amount, 0),
    [activeCycle.supplementaryIncomes]
  );
  const totalIncome = activeCycle.salaryAmount + suppTotal;

  const categories = useMemo(
    () =>
      computeCategorySummaries(
        activeCycle.categories,
        activeCycle.subsections,
        totalIncome
      ),
    [activeCycle.categories, activeCycle.subsections, totalIncome]
  );

  const activeCategoryName = selectedCategory
    ? categories.find((c) => c.type === selectedCategory)?.name ?? null
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {activeCategoryName ?? 'Budget Breakdown'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatPrettyDate(activeCycle.startDate)} –{' '}
            {formatPrettyDate(activeCycle.endDate)} • Live Allocated vs. Actual
            vs. Difference
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          {selectedCategory && (
            <Link
              href="/budget"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Show All Categories
            </Link>
          )}
        </div>
      </div>

      {/* Category Progress Tabs */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {categories.map((cat) => {
          const pct = Math.min(
            100,
            Math.max(0, cat.variance.utilizationRatio * 100)
          );
          const overspent = cat.variance.isOverspent;
          const isActive = selectedCategory === cat.type;
          const barColor = overspent
            ? 'bg-red-600'
            : cat.type === 'savings'
              ? 'bg-emerald-600'
              : 'bg-[#1E64C8]';

          return (
            <Link
              key={cat.id}
              href={isActive ? '/budget' : `/budget?category=${cat.type}`}
              className={`rounded-2xl border p-4 shadow-xs transition ${
                isActive
                  ? 'border-[#0F3D7A] bg-[#DBEAFE]/35 ring-2 ring-[#0F3D7A]/20 dark:border-blue-400 dark:bg-blue-950/40 dark:ring-blue-400/20'
                  : 'border-slate-200 bg-white hover:border-[#1E64C8]/40 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {cat.name}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isActive
                      ? 'bg-[#0F3D7A] text-white dark:bg-blue-500'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {formatPercent(cat.shareOfIncome)}
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-3 flex items-baseline justify-between text-xs">
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {cat.actualTotal === 0
                    ? '-'
                    : formatCurrency(cat.actualTotal, currency)}{' '}
                  / {formatCurrency(cat.allocatedAmount, currency)}
                </span>
                <span
                  className={`tabular-nums font-bold ${
                    overspent
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(cat.variance.difference, currency, {
                    showPlusSign: true,
                  })}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <BudgetBreakdownView
        key={selectedCategory ?? 'all'}
        cycle={activeCycle}
        categoryFilter={selectedCategory}
        defaultCollapsed={!selectedCategory}
      />
    </div>
  );
}

export default function BudgetPage() {
  return (
    <Suspense fallback={null}>
      <BudgetPageContent />
    </Suspense>
  );
}
