'use client';

import React from 'react';
import { BudgetBreakdownView } from '@/components/BudgetBreakdownView';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import { useBudgetStore } from '@/store/budgetStore';

export default function BudgetPage() {
  const { activeCycle } = useBudgetStore();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Budget Breakdown
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {formatPrettyDate(activeCycle.startDate)} –{' '}
          {formatPrettyDate(activeCycle.endDate)} • Live Allocated vs. Actual
          vs. Difference
        </p>
      </div>
      <BudgetBreakdownView cycle={activeCycle} />
    </div>
  );
}
