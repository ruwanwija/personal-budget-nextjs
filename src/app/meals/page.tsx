'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Utensils,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import {
  formatCurrency,
  parseNonNegativeNumber,
  sanitizeNonNegativeNumericInput,
} from '@/domain/currencyFormatter';
import {
  formatShortDate,
  splitCycleIntoWeeks,
} from '@/domain/cycleDateCalculator';
import {
  computeCycleFoodTotal,
  computeDayTotal,
  computeSlotWeeklyTotal,
  computeTemplateWeeklyTotal,
  FULL_DAY_NAMES,
  MEAL_SLOTS,
  mealCellKey,
  SHORT_DAY_NAMES,
} from '@/domain/mealCalculator';
import { MealSlot } from '@/domain/types';
import { useBudgetStore } from '@/store/budgetStore';

function getDaysInSpan(startIso: string, endIso: string) {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const days: Array<{
    iso: string;
    shortDay: string;
    dateNum: number;
    dayOfWeek: number;
  }> = [];
  while (cur <= end && days.length < 14) {
    const jsDay = cur.getDay();
    const dayOfWeek = jsDay === 0 ? 7 : jsDay;
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    days.push({
      iso: `${y}-${m}-${d}`,
      shortDay: SHORT_DAY_NAMES[dayOfWeek - 1],
      dateNum: cur.getDate(),
      dayOfWeek,
    });
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

export default function MealsPage() {
  const {
    state,
    activeCycle,
    createMealMode,
    deleteMealMode,
    updateTemplateCell,
    assignWeekMode,
    setWeekMealOverride,
    clearWeekMealOverride,
  } = useBudgetStore();

  const currency = state.preferences.currencyFormat;
  const syncLabel =
    state.preferences.mealSyncTarget === 'actual'
      ? 'Food Actual Amount'
      : 'Food Allocated Budget';

  const [selectedModeId, setSelectedModeId] = useState<string | null>(null);
  const selectedMode = selectedModeId
    ? state.mealModes.find((m) => m.id === selectedModeId) ?? null
    : null;

  const [cellModal, setCellModal] = useState<{
    kind: 'template' | 'week';
    modeId?: string;
    assignmentId?: string;
    dayOfWeek: number;
    slot: MealSlot;
    title: string;
    subtitle: string;
    initialAmount: number | null;
    canReset?: boolean;
  } | null>(null);
  const [cellInput, setCellInput] = useState('');

  const [newModeOpen, setNewModeOpen] = useState(false);
  const [newModeName, setNewModeName] = useState('');
  const [copyFromId, setCopyFromId] = useState<string>(
    state.mealModes[0]?.id ?? ''
  );

  const [overrideWeekId, setOverrideWeekId] = useState<string | null>(null);
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>(
    {}
  );

  const weekSpans = useMemo(
    () => splitCycleIntoWeeks(activeCycle),
    [activeCycle]
  );

  const cycleMeals = useMemo(
    () => computeCycleFoodTotal(activeCycle.weeklyAssignments, state.mealModes),
    [activeCycle.weeklyAssignments, state.mealModes]
  );

  const templateWeeklyTotal = selectedMode
    ? computeTemplateWeeklyTotal(selectedMode.matrix)
    : 0;

  const activeOverrideWeek = useMemo(
    () =>
      cycleMeals.weeks.find((w) => w.assignmentId === overrideWeekId) ?? null,
    [cycleMeals.weeks, overrideWeekId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Weekly Meal Planner
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mode-wise Mon–Sun schedules auto-synced to your monthly Food budget
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewModeName('');
            setCopyFromId(state.mealModes[0]?.id ?? '');
            setNewModeOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
        >
          <Plus className="h-4 w-4" />
          New Meal Mode
        </button>
      </div>

      {/* Monthly Rollup Hero */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-5 text-white shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Utensils className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              Monthly Food Rollup ({cycleMeals.weeks.length} weeks)
            </div>
            <div className="tabular-nums text-2xl font-extrabold">
              {formatCurrency(cycleMeals.monthlyTotal, currency)}
            </div>
            <div className="text-xs text-[#DBEAFE]">
              Automatically synced to {syncLabel}
            </div>
          </div>
        </div>
      </section>

      {/* Mode Template Buttons */}
      {state.mealModes.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {state.mealModes.map((mode) => {
              const modeTotal = computeTemplateWeeklyTotal(mode.matrix);
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedModeId(mode.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:border-[#0F3D7A]/40 hover:bg-[#DBEAFE]/40 hover:text-[#0F3D7A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>{mode.name}</span>
                  <span className="tabular-nums rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-extrabold text-[#0F3D7A] dark:bg-slate-800 dark:text-blue-300">
                    {formatCurrency(modeTotal, currency)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Meal Mode Table Popup */}
      <Modal
        open={Boolean(selectedMode)}
        onClose={() => {
          if (cellModal) return;
          setSelectedModeId(null);
        }}
        title={selectedMode ? `${selectedMode.name} Meal Schedule` : ''}
        subtitle={
          selectedMode
            ? `Weekly Total: ${formatCurrency(templateWeeklyTotal, currency)} • Click any cell to edit cost or mark skipped (—)`
            : ''
        }
        maxWidthClass="max-w-4xl"
      >
        {selectedMode && (
          <div className="space-y-3">
            {!selectedMode.isDefault && state.mealModes.length > 2 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    deleteMealMode(selectedMode.id);
                    setSelectedModeId(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Custom Mode
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <thead>
                  <tr className="bg-[#0F3D7A]/[0.06] text-left text-xs font-bold text-slate-700 dark:bg-blue-950/30 dark:text-slate-200">
                    <th className="px-4 py-3">Meal</th>
                    {SHORT_DAY_NAMES.map((day) => (
                      <th key={day} className="px-3 py-3 text-right">
                        {day}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right">Weekly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MEAL_SLOTS.map(({ key, label }) => (
                    <tr key={key}>
                      <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                        {label}
                      </td>
                      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                        const val = selectedMode.matrix[mealCellKey(day, key)] ?? null;
                        return (
                          <td key={day} className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCellInput(val === null ? '' : String(val));
                                setCellModal({
                                  kind: 'template',
                                  modeId: selectedMode.id,
                                  dayOfWeek: day,
                                  slot: key,
                                  title: `${selectedMode.name} • ${FULL_DAY_NAMES[day - 1]} ${label}`,
                                  subtitle:
                                    'Updates the base mode template and recalculates monthly Food totals.',
                                  initialAmount: val,
                                });
                              }}
                              className={`tabular-nums inline-block rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                val === null
                                  ? 'bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-slate-800'
                                  : 'bg-[#DBEAFE]/70 text-[#0F3D7A] hover:bg-[#DBEAFE] dark:bg-blue-950/60 dark:text-blue-200'
                              }`}
                            >
                              {val === null ? '—' : formatCurrency(val, currency)}
                            </button>
                          </td>
                        );
                      })}
                      <td className="tabular-nums px-4 py-2.5 text-right font-bold text-slate-900 dark:text-white">
                        {formatCurrency(
                          computeSlotWeeklyTotal(selectedMode.matrix, key),
                          currency
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#DBEAFE]/35 font-bold dark:bg-blue-950/20">
                    <td className="px-4 py-3 text-xs uppercase text-[#0F3D7A] dark:text-blue-200">
                      Daily Total
                    </td>
                    {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                      <td
                        key={day}
                        className="tabular-nums px-3 py-3 text-right text-xs text-slate-800 dark:text-slate-200"
                      >
                        {formatCurrency(
                          computeDayTotal(selectedMode.matrix, day),
                          currency
                        )}
                      </td>
                    ))}
                    <td className="tabular-nums px-4 py-3 text-right text-sm font-extrabold text-[#0F3D7A] dark:text-blue-200">
                      {formatCurrency(templateWeeklyTotal, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Cycle Weekly Assignments */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Cycle Weekly Assignments
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assign a lifestyle mode to each week. Override individual meals for
            a single week without changing the base template.
          </p>
        </div>

        <div className="space-y-3">
          {cycleMeals.weeks.map((week, idx) => {
            const span = weekSpans[idx];
            const weekDays = span
              ? getDaysInSpan(span.startDate, span.endDate)
              : [1, 2, 3, 4, 5, 6, 7].map((d) => ({
                  iso: String(d),
                  shortDay: SHORT_DAY_NAMES[d - 1],
                  dateNum: d,
                  dayOfWeek: d,
                }));
            const isExpanded = Boolean(expandedWeeks[week.assignmentId]);
            const mealTotals = MEAL_SLOTS.map(({ key, label }) => ({
              key,
              label,
              total: weekDays.reduce(
                (sum, d) =>
                  sum + (week.effectiveMatrix[mealCellKey(d.dayOfWeek, key)] ?? 0),
                0
              ),
            }));

            return (
              <div
                key={week.assignmentId}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWeeks((prev) => ({
                          ...prev,
                          [week.assignmentId]: !isExpanded,
                        }))
                      }
                      className="flex items-start gap-2 text-left"
                    >
                      <span className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Week {week.weekIndex}
                        </div>
                        {span && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {formatShortDate(span.startDate)} –{' '}
                            {formatShortDate(span.endDate)} ({span.dayCount}d)
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={week.modeId}
                        onChange={(e) =>
                          assignWeekMode(week.assignmentId, e.target.value)
                        }
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {state.mealModes.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWeeks((prev) => ({
                            ...prev,
                            [week.assignmentId]: !isExpanded,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          week.overrideKeys.size > 0
                            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        {isExpanded
                          ? 'Hide Days'
                          : week.overrideKeys.size > 0
                            ? `Days (${week.overrideKeys.size} edited)`
                            : 'Show Days'}
                      </button>
                      <div className="tabular-nums pl-1 text-base font-extrabold text-[#0F3D7A] dark:text-blue-300">
                        {formatCurrency(week.effectiveTotal, currency)}
                      </div>
                    </div>
                  </div>

                  {/* Separate Meal-Wise Summary Strip */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {mealTotals.map((m) => (
                      <div
                        key={m.key}
                        className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          {m.label}
                        </div>
                        <div className="tabular-nums mt-0.5 text-xs font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(m.total, currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Days Included in Week — Separate Meal-Wise Table */}
                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#0F3D7A]/[0.05] text-left font-bold text-slate-700 dark:bg-blue-950/30 dark:text-slate-200">
                            <th className="px-4 py-2.5">Day</th>
                            {MEAL_SLOTS.map(({ key, label }) => (
                              <th key={key} className="px-3 py-2.5 text-right">
                                {label}
                              </th>
                            ))}
                            <th className="px-4 py-2.5 text-right">Day Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {weekDays.map((d) => {
                            const dayTotal = computeDayTotal(
                              week.effectiveMatrix,
                              d.dayOfWeek
                            );
                            return (
                              <tr
                                key={d.iso}
                                className="hover:bg-white/80 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-4 py-2 font-semibold text-slate-800 dark:text-slate-100">
                                  {d.shortDay}{' '}
                                  <span className="text-slate-400">
                                    {span ? d.dateNum : ''}
                                  </span>
                                </td>
                                {MEAL_SLOTS.map(({ key, label }) => {
                                  const cellK = mealCellKey(d.dayOfWeek, key);
                                  const val =
                                    week.effectiveMatrix[cellK] ?? null;
                                  const overridden =
                                    week.overrideKeys.has(cellK);
                                  return (
                                    <td
                                      key={key}
                                      className="px-2 py-1.5 text-right"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCellInput(
                                            val === null ? '' : String(val)
                                          );
                                          setCellModal({
                                            kind: 'week',
                                            assignmentId: week.assignmentId,
                                            dayOfWeek: d.dayOfWeek,
                                            slot: key,
                                            title: `Week ${week.weekIndex} • ${FULL_DAY_NAMES[d.dayOfWeek - 1]} ${label}`,
                                            subtitle: `Overrides Week ${week.weekIndex} only without changing ${week.modeName}.`,
                                            initialAmount: val,
                                            canReset: overridden,
                                          });
                                        }}
                                        className={`tabular-nums rounded-lg px-2.5 py-1 font-semibold transition ${
                                          overridden
                                            ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400 dark:bg-amber-950/60 dark:text-amber-200'
                                            : val === null
                                              ? 'bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-slate-800'
                                              : 'bg-[#DBEAFE]/70 text-[#0F3D7A] hover:bg-[#DBEAFE] dark:bg-blue-950/60 dark:text-blue-200'
                                        }`}
                                      >
                                        {val === null
                                          ? '—'
                                          : formatCurrency(val, currency)}
                                      </button>
                                    </td>
                                  );
                                })}
                                <td className="tabular-nums px-4 py-2 text-right font-bold text-slate-900 dark:text-white">
                                  {formatCurrency(dayTotal, currency)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Week Override Matrix Modal */}
      <Modal
        open={activeOverrideWeek !== null}
        onClose={() => setOverrideWeekId(null)}
        title={
          activeOverrideWeek
            ? `Week ${activeOverrideWeek.weekIndex} Overrides (${activeOverrideWeek.modeName})`
            : 'Week Overrides'
        }
        subtitle="Click any meal to override it for this week only — the base mode template stays untouched."
        maxWidthClass="max-w-3xl"
      >
        {activeOverrideWeek && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs font-semibold dark:bg-slate-800">
              <span>Effective Week Total</span>
              <span className="tabular-nums text-sm font-extrabold text-[#0F3D7A] dark:text-blue-300">
                {formatCurrency(activeOverrideWeek.effectiveTotal, currency)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left dark:bg-slate-800">
                    <th className="px-3 py-2">Meal</th>
                    {SHORT_DAY_NAMES.map((d) => (
                      <th key={d} className="px-2 py-2 text-right">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MEAL_SLOTS.map(({ key, label }) => (
                    <tr key={key}>
                      <td className="px-3 py-2 font-semibold">{label}</td>
                      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                        const cellK = mealCellKey(day, key);
                        const val = activeOverrideWeek.effectiveMatrix[cellK] ?? null;
                        const overridden =
                          activeOverrideWeek.overrideKeys.has(cellK);
                        return (
                          <td key={day} className="px-1.5 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCellInput(val === null ? '' : String(val));
                                setCellModal({
                                  kind: 'week',
                                  assignmentId: activeOverrideWeek.assignmentId,
                                  dayOfWeek: day,
                                  slot: key,
                                  title: `Week ${activeOverrideWeek.weekIndex} • ${FULL_DAY_NAMES[day - 1]} ${label}`,
                                  subtitle: `Overrides Week ${activeOverrideWeek.weekIndex} only without changing ${activeOverrideWeek.modeName}.`,
                                  initialAmount: val,
                                  canReset: overridden,
                                });
                              }}
                              className={`tabular-nums rounded-lg px-2 py-1 font-semibold ${
                                overridden
                                  ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400 dark:bg-amber-950/60 dark:text-amber-200'
                                  : val === null
                                    ? 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                                    : 'bg-[#DBEAFE]/70 text-[#0F3D7A] dark:bg-blue-950/60 dark:text-blue-200'
                              }`}
                            >
                              {val === null ? '—' : formatCurrency(val, currency)}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Cell Editor Modal */}
      <Modal
        open={cellModal !== null}
        onClose={() => setCellModal(null)}
        title={cellModal?.title ?? 'Edit Meal Cost'}
        subtitle={cellModal?.subtitle}
      >
        {cellModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const isBlank = cellInput.trim() === '';
              const amt = isBlank ? null : parseNonNegativeNumber(cellInput);
              if (cellModal.kind === 'template' && cellModal.modeId) {
                updateTemplateCell(
                  cellModal.modeId,
                  cellModal.dayOfWeek,
                  cellModal.slot,
                  amt
                );
              } else if (cellModal.kind === 'week' && cellModal.assignmentId) {
                setWeekMealOverride({
                  assignmentId: cellModal.assignmentId,
                  dayOfWeek: cellModal.dayOfWeek,
                  slot: cellModal.slot,
                  amount: amt,
                  isSkipped: isBlank,
                });
              }
              setCellModal(null);
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Meal Cost (leave blank or click Skip for —)
              </label>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={cellInput}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean !== null) setCellInput(clean);
                }}
                placeholder="e.g., 250"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (cellModal.kind === 'template' && cellModal.modeId) {
                      updateTemplateCell(
                        cellModal.modeId,
                        cellModal.dayOfWeek,
                        cellModal.slot,
                        null
                      );
                    } else if (
                      cellModal.kind === 'week' &&
                      cellModal.assignmentId
                    ) {
                      setWeekMealOverride({
                        assignmentId: cellModal.assignmentId,
                        dayOfWeek: cellModal.dayOfWeek,
                        slot: cellModal.slot,
                        amount: null,
                        isSkipped: true,
                      });
                    }
                    setCellModal(null);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Skip (—)
                </button>
                {cellModal.canReset && cellModal.assignmentId && (
                  <button
                    type="button"
                    onClick={() => {
                      clearWeekMealOverride(
                        cellModal.assignmentId!,
                        cellModal.dayOfWeek,
                        cellModal.slot
                      );
                      setCellModal(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* New Custom Meal Mode Modal */}
      <Modal
        open={newModeOpen}
        onClose={() => setNewModeOpen(false)}
        title="Create Custom Meal Mode"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newModeName.trim()) return;
            const id = createMealMode(newModeName.trim(), copyFromId || null);
            setSelectedModeId(id);
            setNewModeOpen(false);
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Mode Name
            </label>
            <input
              type="text"
              autoFocus
              value={newModeName}
              onChange={(e) => setNewModeName(e.target.value)}
              placeholder="e.g., Office Week, Travel, Fasting"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Start From Template
            </label>
            <select
              value={copyFromId}
              onChange={(e) => setCopyFromId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Blank (all skipped)</option>
              {state.mealModes.map((m) => (
                <option key={m.id} value={m.id}>
                  Copy from {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewModeOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Create Mode
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
