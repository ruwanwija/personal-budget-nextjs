'use client';

import React from 'react';
import { HistoryReportsPanel } from '@/components/HistoryReportsPanel';

export default function HistoryPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          History &amp; Reports
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Inspect read-only archived cycles, review past shortfall notes, and
          export PDF or CSV reports
        </p>
      </div>
      <HistoryReportsPanel />
    </div>
  );
}
