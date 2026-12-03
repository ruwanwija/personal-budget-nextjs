'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArrowRight,
  Calendar,
  Check,
  Coins,
  Edit3,
  Plus,
  PlusCircle,
  RotateCcw,
  Trash2,
  X,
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
  cycleForSalaryDate,
  formatPrettyDate,
  todayIsoLocal,
} from '@/domain/cycleDateCalculator';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import { computeCategorySummaries } from '@/domain/varianceCalculator';
import { useBudgetStore } from '@/store/budgetStore';

export default function DashboardPage() {
  const {
    state,
    activeCycle,
    updateSalary,
    updateSalaryDate,
    addSupplementaryIncome,
    updateSupplementaryIncome,
    deleteSupplementaryIncome,
    resetIncome,
    closeActiveCycleAndStartNext,
  } = useBudgetStore();

  const currency = state.preferences.currencyFormat;

  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [salaryInput, setSalaryInput] = useState('');

  const [resetIncomeModalOpen, setResetIncomeModalOpen] = useState(false);

  const [salaryDateModalOpen, setSalaryDateModalOpen] = useState(false);
  const [salaryDateInput, setSalaryDateInput] = useState('');

  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraLabel, setExtraLabel] = useState('');
  const [extraAmount, setExtraAmount] = useState('');

  const [selectedExtraTab, setSelectedExtraTab] = useState<string | 'new' | null>(
    null
  );
  const [inlineNewName, setInlineNewName] = useState('');
  const [inlineNewAmount, setInlineNewAmount] = useState('');
  const [inlineEditName, setInlineEditName] = useState('');
  const [inlineEditAmount, setInlineEditAmount] = useState('');

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const cycleProgress = useMemo(
    () => computeCycleProgress(activeCycle, todayIsoLocal()),
    [activeCycle]
  );

  const previewSalaryWindow = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(salaryDateInput)) return null;
    try {
      return cycleForSalaryDate(salaryDateInput, 30);
    } catch {
      return null;
    }
  }, [salaryDateInput]);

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

  const savingsCat = categories.find((c) => c.type === 'savings');
  const closeShortfallCheck = evaluateSavingsShortfall({
    allocatedSavings: savingsCat?.allocatedAmount ?? 0,
    actualSavings: savingsCat?.actualTotal ?? 0,
    reasonText: activeCycle.shortfallLog?.reasonText ?? '',
    hasRecordedActual: true,
  });

  return (
    <div className="space-y-5">
      {/* Royal Blue Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100">
                <Calendar className="h-3.5 w-3.5" />
                Salary Date: {formatPrettyDate(activeCycle.startDate)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSalaryDateInput(activeCycle.startDate);
                  setSalaryDateModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-white/30"
              >
                <Edit3 className="h-3 w-3" />
                Edit Salary Date
              </button>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {formatPrettyDate(activeCycle.startDate)} –{' '}
              {formatPrettyDate(activeCycle.endDate)}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-bold">
              {cycleProgress.status === 'upcoming'
                ? `Starts in ${cycleProgress.daysUntilStart}d`
                : cycleProgress.status === 'completed'
                  ? '30-day cycle ended'
                  : `${cycleProgress.daysLeft} ${
                      cycleProgress.daysLeft === 1 ? 'day' : 'days'
                    } left`}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs text-blue-100">
            <span>
              {cycleProgress.status === 'upcoming'
                ? `Cycle Progress • 0 of ${cycleProgress.totalDays} days`
                : `Cycle Progress • Day ${cycleProgress.currentDay} of ${cycleProgress.totalDays}`}
            </span>
            <span className="tabular-nums font-semibold">
              {Math.round(cycleProgress.progressPercent)}% (
              {cycleProgress.currentDay}/{cycleProgress.totalDays} days)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-[#DBEAFE] transition-all duration-300"
              style={{ width: `${cycleProgress.progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Salary & KPI Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Monthly Income
            </div>
            <div className="tabular-nums mt-0.5 text-3xl font-extrabold text-[#0F3D7A] dark:text-blue-300">
              {formatCurrency(totalIncome, currency)}
            </div>
            {suppTotal > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                Salary {formatCurrency(activeCycle.salaryAmount, currency)} + Extra{' '}
                {formatCurrency(suppTotal, currency)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSalaryInput(String(activeCycle.salaryAmount));
                setSalaryModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Salary
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedExtraTab('new');
                setInlineNewName('');
                setInlineNewAmount('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DBEAFE] px-3 py-2 text-xs font-semibold text-[#0F3D7A] hover:bg-blue-200 dark:bg-blue-950/70 dark:text-blue-200"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Extra Income
            </button>
            <button
              type="button"
              onClick={() => setResetIncomeModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Income
            </button>
          </div>
        </div>
      </section>

      {/* Extra Income Tabs (between Total Monthly Income and Category Progress) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-[#0F3D7A] dark:text-blue-300" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Extra Income
            </h2>
            {suppTotal > 0 && (
              <span className="tabular-nums rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                +{formatCurrency(suppTotal, currency)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (selectedExtraTab === 'new') {
                setSelectedExtraTab(null);
              } else {
                setSelectedExtraTab('new');
                setInlineNewName('');
                setInlineNewAmount('');
              }
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              selectedExtraTab === 'new'
                ? 'bg-[#0F3D7A] text-white'
                : 'bg-[#DBEAFE] text-[#0F3D7A] hover:bg-blue-200 dark:bg-blue-950/70 dark:text-blue-200'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Extra Income
          </button>
        </div>

        {/* Extra Income Tabs Strip */}
        {activeCycle.supplementaryIncomes.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {activeCycle.supplementaryIncomes.map((inc) => {
              const isSelected = selectedExtraTab === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setSelectedExtraTab(null);
                    } else {
                      setSelectedExtraTab(inc.id);
                      setInlineEditName(inc.label);
                      setInlineEditAmount(String(inc.amount));
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs transition ${
                    isSelected
                      ? 'border-[#0F3D7A] bg-[#0F3D7A] text-white shadow-xs dark:border-blue-500 dark:bg-[#1E64C8]'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#1E64C8]/40 hover:bg-[#DBEAFE]/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100'
                  }`}
                >
                  <span className="font-semibold">{inc.label}</span>
                  <span
                    className={`tabular-nums rounded-md px-1.5 py-0.5 font-extrabold ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    }`}
                  >
                    +{formatCurrency(inc.amount, currency)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          selectedExtraTab !== 'new' && (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              No extra income added yet. Click <strong>Add Extra Income</strong>{' '}
              to add a source with name and amount.
            </p>
          )
        )}

        {/* Inline Add Extra Income Panel */}
        {selectedExtraTab === 'new' && (
          <form
            className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-blue-200 bg-[#DBEAFE]/30 p-3 sm:grid-cols-12 dark:border-blue-900 dark:bg-blue-950/25"
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseNonNegativeNumber(inlineNewAmount);
              if (!inlineNewName.trim() || amt <= 0) return;
              addSupplementaryIncome(inlineNewName.trim(), amt);
              setInlineNewName('');
              setInlineNewAmount('');
              setSelectedExtraTab(null);
            }}
          >
            <div className="sm:col-span-6">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Name
              </label>
              <input
                type="text"
                autoFocus
                required
                placeholder="e.g., Freelance, Bonus, Overtime"
                value={inlineNewName}
                onChange={(e) => setInlineNewName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Amount
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="e.g., 10000"
                value={inlineNewAmount}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean !== null) setInlineNewAmount(clean);
                }}
                className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex items-end gap-1.5 sm:col-span-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#0F3D7A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E64C8]"
              >
                Save
              </button>
              <button
                type="button"
                aria-label="Cancel"
                onClick={() => setSelectedExtraTab(null)}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* Inline Edit Selected Extra Income Tab Panel */}
        {selectedExtraTab &&
          selectedExtraTab !== 'new' &&
          (() => {
            const activeInc = activeCycle.supplementaryIncomes.find(
              (i) => i.id === selectedExtraTab
            );
            if (!activeInc) return null;
            return (
              <form
                className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 dark:border-slate-700 dark:bg-slate-800/50"
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = parseNonNegativeNumber(inlineEditAmount);
                  if (!inlineEditName.trim() || amt <= 0) return;
                  updateSupplementaryIncome(
                    activeInc.id,
                    inlineEditName.trim(),
                    amt
                  );
                  setSelectedExtraTab(null);
                }}
              >
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={inlineEditName}
                    onChange={(e) => setInlineEditName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Amount
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={inlineEditAmount}
                    onChange={(e) => {
                      const clean = sanitizeNonNegativeNumericInput(
                        e.target.value
                      );
                      if (clean !== null) setInlineEditAmount(clean);
                    }}
                    className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0F3D7A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E64C8]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Update
                  </button>
                  <button
                    type="button"
                    title="Delete extra income"
                    onClick={() => {
                      deleteSupplementaryIncome(activeInc.id);
                      setSelectedExtraTab(null);
                    }}
                    className="rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setSelectedExtraTab(null)}
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </form>
            );
          })()}
      </section>

      {/* 3 Primary Categories Progress */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Category Progress
          </h2>
          <Link
            href="/budget"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E64C8] hover:underline dark:text-blue-300"
          >
            Full Breakdown
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {categories.map((cat) => {
            const pct = Math.min(100, Math.max(0, cat.variance.utilizationRatio * 100));
            const overspent = cat.variance.isOverspent;
            const barColor = overspent
              ? 'bg-red-600'
              : cat.type === 'savings'
                ? 'bg-emerald-600'
                : 'bg-[#1E64C8]';

            return (
              <Link
                key={cat.id}
                href="/budget"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#1E64C8]/40 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {cat.name}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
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
                    {formatCurrency(cat.actualTotal, currency)} /{' '}
                    {formatCurrency(cat.allocatedAmount, currency)}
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
      </section>

      {/* Finalize Cycle Action */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setCloseError(null);
            setCloseModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-[#0F3D7A]/30 bg-white px-4 py-2.5 text-xs font-bold text-[#0F3D7A] shadow-xs transition hover:bg-[#DBEAFE]/50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
        >
          <Archive className="h-4 w-4" />
          Finalize Cycle &amp; Start Next Period
        </button>
      </div>

      {/* Edit Salary Date Modal (30-Day Cycle Progress) */}
      <Modal
        open={salaryDateModalOpen}
        onClose={() => setSalaryDateModalOpen(false)}
        title="Edit Salary Date"
        subtitle="Sets Day 1 of your active cycle and automatically counts 30 days of cycle progress."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!previewSalaryWindow) return;
            updateSalaryDate(salaryDateInput, 30);
            setSalaryDateModalOpen(false);
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Salary Date (Day 1 of 30)
            </label>
            <input
              type="date"
              required
              value={salaryDateInput}
              onChange={(e) => setSalaryDateInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {previewSalaryWindow && (
            <div className="rounded-xl border border-blue-200 bg-[#DBEAFE]/50 p-3 text-xs text-[#0F3D7A] dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <div className="font-bold">30-Day Cycle Preview</div>
              <div className="mt-1">
                {formatPrettyDate(previewSalaryWindow.startDate)} –{' '}
                {formatPrettyDate(previewSalaryWindow.endDate)} (30 days)
              </div>
              {(() => {
                const previewProg = computeCycleProgress(
                  previewSalaryWindow,
                  todayIsoLocal()
                );
                return (
                  <div className="mt-1 opacity-90">
                    {previewProg.status === 'upcoming'
                      ? `Starts in ${previewProg.daysUntilStart} days • 0/30 days elapsed`
                      : previewProg.status === 'completed'
                        ? 'Completed • 30/30 days elapsed (100%)'
                        : `Today is Day ${previewProg.currentDay} of 30 • ${previewProg.daysLeft} days left (${Math.round(previewProg.progressPercent)}%)`}
                  </div>
                );
              })()}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSalaryDateModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!previewSalaryWindow}
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8] disabled:opacity-50"
            >
              Save Salary Date
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Income Confirmation Modal */}
      <Modal
        open={resetIncomeModalOpen}
        onClose={() => setResetIncomeModalOpen(false)}
        title="Reset Monthly Income"
        subtitle="Clears all extra income entries for this cycle and resets your base salary."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Choose how you would like to reset income for the active cycle:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setResetIncomeModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                resetIncome('zero');
                setSelectedExtraTab(null);
                setResetIncomeModalOpen(false);
              }}
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
            >
              Reset to {formatCurrency(0, currency)}
            </button>
            <button
              type="button"
              onClick={() => {
                resetIncome('default');
                setSelectedExtraTab(null);
                setResetIncomeModalOpen(false);
              }}
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E64C8]"
            >
              Reset to Default (
              {formatCurrency(state.preferences.defaultSalary, currency)})
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Salary Modal */}
      <Modal
        open={salaryModalOpen}
        onClose={() => setSalaryModalOpen(false)}
        title="Monthly Salary"
        subtitle="Update your base monthly salary for the active cycle."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            updateSalary(parseNonNegativeNumber(salaryInput));
            setSalaryModalOpen(false);
          }}
        >
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={salaryInput}
            onChange={(e) => {
              const clean = sanitizeNonNegativeNumericInput(e.target.value);
              if (clean !== null) setSalaryInput(clean);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSalaryModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Save Salary
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplementary Income Modal */}
      <Modal
        open={extraModalOpen}
        onClose={() => setExtraModalOpen(false)}
        title="Supplementary Income"
        subtitle="Add freelance, bonus, or side income to this cycle."
      >
        <div className="space-y-4">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseNonNegativeNumber(extraAmount);
              if (!extraLabel.trim() || amt <= 0) return;
              addSupplementaryIncome(extraLabel.trim(), amt);
              setExtraLabel('');
              setExtraAmount('');
            }}
          >
            <input
              type="text"
              placeholder="Source (e.g., Bonus)"
              value={extraLabel}
              onChange={(e) => setExtraLabel(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Amount"
              value={extraAmount}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean !== null) setExtraAmount(clean);
              }}
              className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Add
            </button>
          </form>

          {activeCycle.supplementaryIncomes.length > 0 && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeCycle.supplementaryIncomes.map((inc) => (
                <li
                  key={inc.id}
                  className="flex items-center justify-between py-2 text-sm"
                >
                  <span>{inc.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-bold">
                      {formatCurrency(inc.amount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteSupplementaryIncome(inc.id)}
                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      {/* Close Cycle Confirmation Modal */}
      <Modal
        open={closeModalOpen}
        onClose={() => setCloseModalOpen(false)}
        title="Finalize & Archive Active Cycle?"
      >
        <div className="space-y-4">
          {!closeShortfallCheck.canCloseCycle ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              <p className="font-bold">Shortfall Reason Required</p>
              <p className="mt-1 text-xs">{closeShortfallCheck.validationError}</p>
              <Link
                href="/budget"
                onClick={() => setCloseModalOpen(false)}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Go to Savings &amp; Record Reason
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                This cycle will be archived as a read-only record (preserving
                all budgets, actuals, variances, meal modes, and shortfall
                notes), and your next cycle will begin automatically on day{' '}
                <strong>
                  {state.preferences.pendingNextCycleStartDay ??
                    state.preferences.cycleStartDay}
                </strong>
                .
              </p>
              {closeError && (
                <p className="text-xs font-semibold text-red-600">
                  {closeError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCloseModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = closeActiveCycleAndStartNext();
                    if (!res.ok) {
                      setCloseError(res.error ?? 'Could not close cycle.');
                    } else {
                      setCloseModalOpen(false);
                    }
                  }}
                  className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
                >
                  Close &amp; Start Next
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
