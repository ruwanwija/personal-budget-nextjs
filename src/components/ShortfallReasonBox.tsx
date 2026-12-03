'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatCurrency } from '@/domain/currencyFormatter';
import { ShortfallEvaluation } from '@/domain/shortfallValidator';
import { CurrencyFormatStyle } from '@/domain/types';

interface ShortfallReasonBoxProps {
  shortfall: ShortfallEvaluation;
  currencyStyle: CurrencyFormatStyle;
  readOnly?: boolean;
  onReasonChange: (text: string) => void;
}

export function ShortfallReasonBox({
  shortfall,
  currencyStyle,
  readOnly = false,
  onReasonChange,
}: ShortfallReasonBoxProps) {
  const active = shortfall.isShortfallActive;
  const formattedShortfall = formatCurrency(
    shortfall.shortfallAmount,
    currencyStyle
  );

  return (
    <div
      className={`mt-3 rounded-xl border p-3.5 transition-all duration-200 ${
        active
          ? 'border-red-300 bg-red-50/90 dark:border-red-900 dark:bg-red-950/40'
          : 'border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/50'
      }`}
    >
      <div className="mb-2 flex items-center gap-2">
        {active ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        )}
        <span
          className={`text-xs font-bold ${
            active
              ? 'text-red-700 dark:text-red-300'
              : !shortfall.hasRecordedActual
                ? 'text-slate-600 dark:text-slate-300'
                : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {active
            ? `Savings Shortfall: ${formattedShortfall} below target`
            : !shortfall.hasRecordedActual
              ? 'Reason for Shortfall (disabled until savings actuals are recorded)'
              : 'Savings target met — shortfall reason disabled'}
        </span>
      </div>

      <label className="block">
        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Reason for Shortfall
        </span>
        <textarea
          rows={active ? 3 : 1}
          disabled={!active || readOnly}
          readOnly={readOnly}
          value={shortfall.reasonText}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder={
            active
              ? 'Explain why actual savings fell below your allocated target...'
              : 'Automatically enabled if actual savings < allocated target'
          }
          className={`w-full resize-y rounded-xl border px-3 py-2 text-sm transition-all focus:outline-none ${
            active
              ? 'border-red-300 bg-white text-slate-900 focus:border-red-500 dark:border-red-800 dark:bg-slate-900 dark:text-white'
              : 'cursor-not-allowed border-slate-200 bg-slate-100/70 text-slate-400 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-500'
          }`}
        />
      </label>

      {active && !shortfall.reasonText.trim() && (
        <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
          Required before finalizing/closing this budget cycle.
        </p>
      )}
    </div>
  );
}
