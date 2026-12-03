'use client';

import React, { useState } from 'react';
import { formatCurrency, formatPercent } from '@/domain/currencyFormatter';
import { CurrencyFormatStyle } from '@/domain/types';

export interface GroupedBarItem {
  id: string;
  label: string;
  expected: number;
  actual: number;
  isSavings?: boolean;
}

export interface PieSliceItem {
  id: string;
  label: string;
  value: number;
  color: string;
}

export const CHART_PALETTE = [
  '#0F3D7A', // Royal Navy
  '#1E64C8', // Ocean Blue
  '#0EA5E9', // Sky Blue
  '#14B8A6', // Teal
  '#6366F1', // Indigo
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#8B5CF6', // Violet
  '#10B981', // Emerald
  '#F97316', // Orange
  '#64748B', // Slate
];

function niceAxisMax(rawMax: number): number {
  if (rawMax <= 0) return 10000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  const step =
    normalized <= 1.2
      ? 1.2
      : normalized <= 1.5
        ? 1.5
        : normalized <= 2
          ? 2
          : normalized <= 2.5
            ? 2.5
            : normalized <= 3
              ? 3
              : normalized <= 4
                ? 4
                : normalized <= 5
                  ? 5
                  : normalized <= 6
                    ? 6
                    : normalized <= 8
                      ? 8
                      : 10;
  return step * magnitude;
}

function compactAxisLabel(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(val));
}

/**
 * Interactive Vertical Grouped Bar Chart comparing Expected Budget vs Real Expenses.
 */
export function ExpectedVsActualBarChart({
  items,
  currency,
}: {
  items: GroupedBarItem[];
  currency: CurrencyFormatStyle;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const maxRaw = items.reduce(
    (m, item) => Math.max(m, item.expected, item.actual),
    0
  );
  const yMax = niceAxisMax(maxRaw);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMax * f);

  const svgWidth = 640;
  const svgHeight = 290;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 56;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const groupWidth = items.length > 0 ? plotW / items.length : plotW;
  const barWidth = Math.min(44, Math.max(16, groupWidth * 0.24));
  const barGap = Math.min(12, Math.max(4, groupWidth * 0.05));

  const hoveredItem = items.find((i) => i.id === hoveredId) ?? null;

  return (
    <div className="space-y-3">
      {/* Legend & Active Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span className="h-3 w-3 rounded-xs bg-[#1E64C8]" />
            Expected Budget
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span className="h-3 w-3 rounded-xs bg-emerald-600" />
            Real Expenses (On/Under)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span className="h-3 w-3 rounded-xs bg-red-600" />
            Real Expenses (Overspent)
          </span>
        </div>

        {hoveredItem && (
          <div className="tabular-nums rounded-xl border border-blue-200 bg-[#DBEAFE]/60 px-3 py-1 font-semibold text-[#0F3D7A] dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
            {hoveredItem.label}: Expected{' '}
            {formatCurrency(hoveredItem.expected, currency)} • Real{' '}
            {formatCurrency(hoveredItem.actual, currency)} (
            {formatCurrency(hoveredItem.expected - hoveredItem.actual, currency, {
              showPlusSign: true,
            })}
            )
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-auto w-full min-w-[420px]"
          role="img"
          aria-label="Expected Budget vs Real Expenses Bar Graph"
        >
          {/* Horizontal gridlines & Y-axis labels */}
          {ticks.map((t, i) => {
            const y = padTop + plotH - (t / yMax) * plotH;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray={i === 0 ? undefined : '4 4'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] font-medium"
                >
                  {compactAxisLabel(t)}
                </text>
              </g>
            );
          })}

          {/* Grouped Bars */}
          {items.map((item, idx) => {
            const centerX = padLeft + idx * groupWidth + groupWidth / 2;
            const expH = (item.expected / yMax) * plotH;
            const actH = (item.actual / yMax) * plotH;
            const expX = centerX - barWidth - barGap / 2;
            const actX = centerX + barGap / 2;
            const expY = padTop + plotH - expH;
            const actY = padTop + plotH - actH;
            const isOverspent = item.actual > item.expected;
            const isHovered = hoveredId === item.id;

            return (
              <g
                key={item.id}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() =>
                  setHoveredId((prev) => (prev === item.id ? null : item.id))
                }
                className="cursor-pointer"
              >
                {/* Hover highlight band */}
                <rect
                  x={padLeft + idx * groupWidth + 6}
                  y={padTop}
                  width={Math.max(0, groupWidth - 12)}
                  height={plotH}
                  rx={10}
                  className={`transition-opacity ${
                    isHovered
                      ? 'fill-blue-500/8 opacity-100'
                      : 'fill-transparent opacity-0'
                  }`}
                />

                {/* Expected Budget Bar */}
                <rect
                  x={expX}
                  y={expY}
                  width={barWidth}
                  height={Math.max(2, expH)}
                  rx={6}
                  fill="#1E64C8"
                  className="transition-all duration-300"
                  opacity={hoveredId && !isHovered ? 0.5 : 1}
                />

                {/* Real Expenses Bar */}
                <rect
                  x={actX}
                  y={actY}
                  width={barWidth}
                  height={Math.max(2, actH)}
                  rx={6}
                  fill={isOverspent ? '#DC2626' : '#15803D'}
                  className="transition-all duration-300"
                  opacity={hoveredId && !isHovered ? 0.5 : 1}
                />

                {/* Value labels above bars */}
                <text
                  x={expX + barWidth / 2}
                  y={Math.max(12, expY - 5)}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-semibold dark:fill-slate-400"
                >
                  {compactAxisLabel(item.expected)}
                </text>
                <text
                  x={actX + barWidth / 2}
                  y={Math.max(12, actY - 5)}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${
                    isOverspent
                      ? 'fill-red-600 dark:fill-red-400'
                      : 'fill-emerald-700 dark:fill-emerald-400'
                  }`}
                >
                  {compactAxisLabel(item.actual)}
                </text>

                {/* X-axis label */}
                <text
                  x={centerX}
                  y={padTop + plotH + 22}
                  textAnchor="middle"
                  className="fill-slate-700 text-[12px] font-bold dark:fill-slate-200"
                >
                  {item.label.length > 20
                    ? `${item.label.slice(0, 18)}…`
                    : item.label}
                </text>
                <text
                  x={centerX}
                  y={padTop + plotH + 38}
                  textAnchor="middle"
                  className={`text-[10px] font-semibold ${
                    isOverspent
                      ? 'fill-red-600 dark:fill-red-400'
                      : 'fill-emerald-700 dark:fill-emerald-400'
                  }`}
                >
                  {item.expected > 0
                    ? `${Math.round((item.actual / item.expected) * 100)}% used`
                    : '—'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Interactive SVG Donut / Pie Chart with hover highlights & detailed legend.
 */
export function InteractivePieChart({
  title,
  subtitle,
  slices,
  currency,
  emptyMessage = 'No amounts recorded yet.',
}: {
  title: string;
  subtitle: string;
  slices: PieSliceItem[];
  currency: CurrencyFormatStyle;
  emptyMessage?: string;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);
  const activeSlice = nonZero.find((s) => s.id === activeId) ?? null;

  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 88;
  const innerR = 52;

  const describeArc = (startAngle: number, endAngle: number, rOut: number) => {
    const startRad = ((startAngle - 90) * Math.PI) / 180;
    const endRad = ((endAngle - 90) * Math.PI) / 180;
    const x1 = cx + rOut * Math.cos(startRad);
    const y1 = cy + rOut * Math.sin(startRad);
    const x2 = cx + rOut * Math.cos(endRad);
    const y2 = cy + rOut * Math.sin(endRad);
    const x3 = cx + innerR * Math.cos(endRad);
    const y3 = cy + innerR * Math.sin(endRad);
    const x4 = cx + innerR * Math.cos(startRad);
    const y4 = cy + innerR * Math.sin(startRad);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    return [
      `M ${x1} ${y1}`,
      `A ${rOut} ${rOut} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${x3} ${y3}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4}`,
      'Z',
    ].join(' ');
  };

  let runningAngle = 0;
  const computedSlices = nonZero.map((s) => {
    const sweep = total > 0 ? (s.value / total) * 360 : 0;
    const start = runningAngle;
    const end = runningAngle + sweep;
    runningAngle = end;
    return { ...s, start, end, ratio: total > 0 ? s.value / total : 0 };
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>

      {total <= 0 ? (
        <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
          <div className="h-16 w-16 rounded-full border-8 border-slate-200 dark:border-slate-700" />
          <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative shrink-0">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              role="img"
              aria-label={title}
            >
              {computedSlices.length === 1 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  stroke={computedSlices[0].color}
                  strokeWidth={outerR - innerR}
                />
              ) : (
                computedSlices.map((s) => {
                  const isActive = activeId === s.id;
                  const gap = 1.2;
                  const start = s.start + gap / 2;
                  const end = Math.max(start + 0.5, s.end - gap / 2);
                  return (
                    <path
                      key={s.id}
                      d={describeArc(start, end, isActive ? outerR + 5 : outerR)}
                      fill={s.color}
                      opacity={activeId && !isActive ? 0.45 : 1}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setActiveId(s.id)}
                      onMouseLeave={() => setActiveId(null)}
                      onClick={() =>
                        setActiveId((prev) => (prev === s.id ? null : s.id))
                      }
                    />
                  );
                })
              )}
            </svg>

            {/* Center Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="max-w-[90px] truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {activeSlice ? activeSlice.label : 'Total'}
              </span>
              <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(activeSlice ? activeSlice.value : total, currency)}
              </span>
              {activeSlice && (
                <span className="text-[11px] font-bold text-[#1E64C8] dark:text-blue-300">
                  {formatPercent(activeSlice.value / total)}
                </span>
              )}
            </div>
          </div>

          {/* Interactive Legend */}
          <div className="max-h-56 w-full flex-1 space-y-1.5 overflow-y-auto pr-1">
            {computedSlices.map((s) => {
              const isActive = activeId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onMouseEnter={() => setActiveId(s.id)}
                  onMouseLeave={() => setActiveId(null)}
                  onClick={() =>
                    setActiveId((prev) => (prev === s.id ? null : s.id))
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                    isActive
                      ? 'bg-[#DBEAFE]/60 dark:bg-blue-950/60'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {s.label}
                    </span>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatCurrency(s.value, currency)}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-400">
                      {formatPercent(s.ratio)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Horizontal Paired Bar Chart for Subsection-by-Subsection Expected vs Real comparison.
 */
export function SubsectionComparisonBars({
  items,
  currency,
}: {
  items: GroupedBarItem[];
  currency: CurrencyFormatStyle;
}) {
  const maxVal = Math.max(
    1,
    ...items.map((i) => Math.max(i.expected, i.actual))
  );

  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500">
        No subsections found for this filter.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => {
        const expPct = (item.expected / maxVal) * 100;
        const actPct = (item.actual / maxVal) * 100;
        const diff = item.expected - item.actual;
        const overspent = diff < 0;

        return (
          <div key={item.id} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {item.label}
              </span>
              <div className="tabular-nums flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  Exp {formatCurrency(item.expected, currency)} • Real{' '}
                  {formatCurrency(item.actual, currency)}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 font-bold ${
                    overspent
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                  }`}
                >
                  {formatCurrency(diff, currency, { showPlusSign: true })}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              {/* Expected bar */}
              <div className="flex items-center gap-2">
                <span className="w-14 text-[10px] font-semibold uppercase text-slate-400">
                  Expected
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#1E64C8] transition-all duration-300"
                    style={{ width: `${Math.max(item.expected > 0 ? 2 : 0, expPct)}%` }}
                  />
                </div>
              </div>

              {/* Real bar */}
              <div className="flex items-center gap-2">
                <span className="w-14 text-[10px] font-semibold uppercase text-slate-400">
                  Real
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      overspent ? 'bg-red-600' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.max(item.actual > 0 ? 2 : 0, actPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
