'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileSpreadsheet,
  FileText,
  History as HistoryIcon,
} from 'lucide-react';
import { BudgetBreakdownView } from '@/components/BudgetBreakdownView';
import { Modal } from '@/components/Modal';
import { formatCurrency } from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import { computeCycleFoodTotal } from '@/domain/mealCalculator';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import { BudgetCycle } from '@/domain/types';
import { computeCategorySummaries } from '@/domain/varianceCalculator';
import { downloadCycleCsv, downloadCyclePdf } from '@/services/reportExport';
import { useBudgetStore } from '@/store/budgetStore';

type HistoryFilter = 'all' | 'shortfall' | 'overspent';

export function HistoryReportsPanel() {
  const { state, activeCycle, archivedCycles } = useBudgetStore();
  const currency = state.preferences.currencyFormat;

  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [inspectCycle, setInspectCycle] = useState<BudgetCycle | null>(null);

  const enrichedArchived = useMemo(() => {
    return archivedCycles.map((cycle) => {
      const supp = cycle.supplementaryIncomes.reduce((s, i) => s + i.amount, 0);
      const totalIncome = cycle.salaryAmount + supp;
      const cats = computeCategorySummaries(
        cycle.categories,
        cycle.subsections,
        totalIncome
      );
      const totalAllocated = cats.reduce((s, c) => s + c.allocatedAmount, 0);
      const totalActual = cats.reduce((s, c) => s + c.actualTotal, 0);
      const netDiff = totalAllocated - totalActual;
      const sav = cats.find((c) => c.type === 'savings');
      const shortfall = evaluateSavingsShortfall({
        allocatedSavings: sav?.allocatedAmount ?? 0,
        actualSavings: sav?.actualTotal ?? 0,
        reasonText: cycle.shortfallLog?.reasonText ?? '',
      });
      const meals = computeCycleFoodTotal(
        cycle.weeklyAssignments,
        state.mealModes
      );
      return {
        cycle,
        totalIncome,
        totalAllocated,
        totalActual,
        netDiff,
        shortfall,
        meals,
      };
    });
  }, [archivedCycles, state.mealModes]);

  const filtered = enrichedArchived.filter((item) => {
    if (filter === 'shortfall') return item.shortfall.isShortfallActive;
    if (filter === 'overspent') return item.netDiff < 0;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Active Cycle Export Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Export Active Cycle Report
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Includes monthly summary ({formatPrettyDate(activeCycle.startDate)} –{' '}
          {formatPrettyDate(activeCycle.endDate)}), full category &amp;
          subsection variance table, savings shortfall justification, and
          mode-wise meal schedules.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              downloadCyclePdf(activeCycle, state.mealModes, currency)
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E64C8]"
          >
            <FileText className="h-4 w-4" />
            Download PDF Report
          </button>
          <button
            type="button"
            onClick={() => downloadCycleCsv(activeCycle, state.mealModes)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download CSV Report
          </button>
        </div>
      </section>

      {/* Filter Chips & Archived Cycles */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Archived Cycles ({enrichedArchived.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'All'],
                ['shortfall', 'With Shortfall'],
                ['overspent', 'Overspent'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-[#0F3D7A] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <HistoryIcon className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              {archivedCycles.length === 0
                ? 'No archived cycles yet'
                : 'No archived cycles match this filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Finalize a cycle from the Dashboard to preserve it here as a
              read-only historical record.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const overspent = item.netDiff < 0;
              return (
                <div
                  key={item.cycle.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatPrettyDate(item.cycle.startDate)} –{' '}
                        {formatPrettyDate(item.cycle.endDate)}
                      </div>
                      <div className="tabular-nums mt-0.5 text-xs text-slate-500">
                        Income: {formatCurrency(item.totalIncome, currency)} •
                        Actual: {formatCurrency(item.totalActual, currency)} •
                        Meals: {formatCurrency(item.meals.monthlyTotal, currency)}
                      </div>
                    </div>
                    <span
                      className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                        overspent
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                      }`}
                    >
                      {formatCurrency(item.netDiff, currency, {
                        showPlusSign: true,
                      })}
                    </span>
                  </div>

                  {item.shortfall.isShortfallActive && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-2.5 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <strong>
                          Shortfall (
                          {formatCurrency(
                            item.shortfall.shortfallAmount,
                            currency
                          )}
                          ):
                        </strong>{' '}
                        {item.shortfall.reasonText || '(No note)'}
                      </span>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadCycleCsv(item.cycle, state.mealModes)
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCyclePdf(item.cycle, state.mealModes, currency)
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectCycle(item.cycle)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DBEAFE] px-3 py-1.5 text-xs font-bold text-[#0F3D7A] hover:bg-blue-200 dark:bg-blue-950/70 dark:text-blue-200"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect Archive
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Read-Only Archived Cycle Inspector Modal */}
      <Modal
        open={inspectCycle !== null}
        onClose={() => setInspectCycle(null)}
        title={
          inspectCycle
            ? `Archived Cycle: ${formatPrettyDate(inspectCycle.startDate)} – ${formatPrettyDate(inspectCycle.endDate)}`
            : 'Archived Cycle'
        }
        subtitle="Read-only historical snapshot preserving budgets, variances, meal modes, and shortfall notes."
        maxWidthClass="max-w-4xl"
      >
        {inspectCycle && (
          <BudgetBreakdownView cycle={inspectCycle} readOnly />
        )}
      </Modal>
    </div>
  );
}
