import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, formatPercent } from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import {
  computeCycleFoodTotal,
  computeTemplateWeeklyTotal,
  MEAL_SLOTS,
  mealCellKey,
  SHORT_DAY_NAMES,
} from '@/domain/mealCalculator';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import {
  BudgetCycle,
  CurrencyFormatStyle,
  MealMode,
  PersistedBudgetState,
} from '@/domain/types';
import {
  computeAllocationGuardrail,
  computeCategorySummaries,
  SubsectionNode,
} from '@/domain/varianceCalculator';

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCycleCsv(
  cycle: BudgetCycle,
  mealModes: MealMode[]
): string {
  const suppTotal = cycle.supplementaryIncomes.reduce(
    (sum, i) => sum + i.amount,
    0
  );
  const totalIncome = cycle.salaryAmount + suppTotal;
  const categories = computeCategorySummaries(
    cycle.categories,
    cycle.subsections,
    totalIncome
  );
  const totalAllocated = categories.reduce((s, c) => s + c.allocatedAmount, 0);
  const totalActual = categories.reduce((s, c) => s + c.actualTotal, 0);
  const savingsCat = categories.find((c) => c.type === 'savings');
  const shortfall = evaluateSavingsShortfall({
    allocatedSavings: savingsCat?.allocatedAmount ?? 0,
    actualSavings: savingsCat?.actualTotal ?? 0,
    reasonText: cycle.shortfallLog?.reasonText ?? '',
  });
  const meals = computeCycleFoodTotal(cycle.weeklyAssignments, mealModes);

  const rows: (string | number)[][] = [
    ['Personal Financial Management - Monthly Cycle Report'],
    ['Cycle Window', `${formatPrettyDate(cycle.startDate)} - ${formatPrettyDate(cycle.endDate)}`],
    ['Status', cycle.isClosed ? 'Archived (Read-Only)' : 'Active'],
    ['Base Salary', cycle.salaryAmount],
    ['Supplementary Income', suppTotal],
    ['Total Income', totalIncome],
    ['Total Allocated', totalAllocated],
    ['Total Actual', totalActual],
    ['Net Difference', totalAllocated - totalActual],
    [],
    ['CATEGORY & SUBSECTION VARIANCE TABLE'],
    ['Category', 'Subsection', 'Parent Group', 'Allocated', 'Actual', 'Difference', 'Status'],
  ];

  const appendNode = (catName: string, node: SubsectionNode, parentName: string) => {
    rows.push([
      catName,
      node.item.name,
      parentName,
      node.effectiveAllocated,
      node.effectiveActual,
      node.variance.difference,
      node.variance.isOverspent ? 'Overspent' : 'On/Under Budget',
    ]);
    for (const child of node.children) {
      appendNode(catName, child, node.item.name);
    }
  };

  for (const cat of categories) {
    rows.push([
      cat.name,
      '(Category Total)',
      '',
      cat.allocatedAmount,
      cat.actualTotal,
      cat.variance.difference,
      cat.variance.isOverspent ? 'Overspent' : 'On/Under Budget',
    ]);
    for (const sub of cat.subsections) {
      appendNode(cat.name, sub, '');
    }
  }

  rows.push([]);
  rows.push(['SAVINGS SHORTFALL ACCOUNTABILITY']);
  rows.push(['Shortfall Active', shortfall.isShortfallActive ? 'Yes' : 'No']);
  rows.push(['Shortfall Amount', shortfall.shortfallAmount]);
  rows.push(['Reason for Shortfall', shortfall.reasonText]);

  rows.push([]);
  rows.push(['WEEKLY MEAL SCHEDULE SUMMARY']);
  rows.push(['Week', 'Assigned Mode', 'Weekly Total']);
  for (const w of meals.weeks) {
    rows.push([`Week ${w.weekIndex}`, w.modeName, w.effectiveTotal]);
  }
  rows.push(['Monthly Meal Rollup Total', '', meals.monthlyTotal]);

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

export function downloadCycleCsv(
  cycle: BudgetCycle,
  mealModes: MealMode[]
): void {
  const csv = buildCycleCsv(cycle, mealModes);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBrowserDownload(blob, `budget_report_${cycle.startDate}.csv`);
}

export function downloadCyclePdf(
  cycle: BudgetCycle,
  mealModes: MealMode[],
  currencyStyle: CurrencyFormatStyle
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const money = (v: number, showPlusSign = false) =>
    formatCurrency(v, currencyStyle, { showPlusSign });

  const suppTotal = cycle.supplementaryIncomes.reduce(
    (sum, i) => sum + i.amount,
    0
  );
  const totalIncome = cycle.salaryAmount + suppTotal;
  const categories = computeCategorySummaries(
    cycle.categories,
    cycle.subsections,
    totalIncome
  );
  const totalAllocated = categories.reduce((s, c) => s + c.allocatedAmount, 0);
  const totalActual = categories.reduce((s, c) => s + c.actualTotal, 0);
  const netDiff = totalAllocated - totalActual;
  const guardrail = computeAllocationGuardrail(
    cycle.salaryAmount,
    suppTotal,
    totalAllocated
  );
  const savingsCat = categories.find((c) => c.type === 'savings');
  const shortfall = evaluateSavingsShortfall({
    allocatedSavings: savingsCat?.allocatedAmount ?? 0,
    actualSavings: savingsCat?.actualTotal ?? 0,
    reasonText: cycle.shortfallLog?.reasonText ?? '',
  });
  const meals = computeCycleFoodTotal(cycle.weeklyAssignments, mealModes);

  // Royal Blue header banner (#0F3D7A)
  doc.setFillColor(15, 61, 122);
  doc.roundedRect(36, 32, 523, 74, 8, 8, 'F');
  doc.setTextColor(191, 219, 254);
  doc.setFontSize(9);
  doc.text('PERSONAL FINANCIAL MANAGEMENT', 52, 52);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Monthly Budget Cycle Report', 52, 72);
  doc.setFontSize(10);
  doc.text(
    `${formatPrettyDate(cycle.startDate)} - ${formatPrettyDate(cycle.endDate)}`,
    52,
    90
  );
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text('TOTAL INCOME', 543, 56, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(money(guardrail.totalIncome), 543, 78, { align: 'right' });

  // KPI cards
  doc.setTextColor(30, 41, 59);
  const kpis = [
    { label: 'Allocated', value: money(totalAllocated), color: [15, 61, 122] as const },
    { label: 'Actual Spend', value: money(totalActual), color: [30, 41, 59] as const },
    {
      label: 'Net Variance',
      value: money(netDiff, true),
      color: netDiff >= 0 ? ([21, 128, 61] as const) : ([220, 38, 38] as const),
    },
  ];
  kpis.forEach((k, idx) => {
    const x = 36 + idx * 179;
    doc.setFillColor(243, 246, 251);
    doc.roundedRect(x, 120, 165, 48, 6, 6, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 12, 137);
    doc.setFontSize(12);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.value, x + 12, 156);
  });

  // Variance table
  const varianceBody: string[][] = [];
  const collect = (catName: string, node: SubsectionNode, depth: number) => {
    const prefix = depth > 0 ? '  - ' : '';
    varianceBody.push([
      depth === 0 ? catName : '',
      `${prefix}${node.item.name}`,
      money(node.effectiveAllocated),
      money(node.effectiveActual),
      money(node.variance.difference, true),
    ]);
    for (const c of node.children) collect(catName, c, depth + 1);
  };

  for (const cat of categories) {
    varianceBody.push([
      cat.name,
      `Category Total (${formatPercent(cat.shareOfIncome)})`,
      money(cat.allocatedAmount),
      money(cat.actualTotal),
      money(cat.variance.difference, true),
    ]);
    for (const sub of cat.subsections) collect(cat.name, sub, 0);
  }

  autoTable(doc, {
    startY: 184,
    head: [['Category', 'Subsection', 'Allocated', 'Actual', 'Difference']],
    body: varianceBody,
    headStyles: { fillColor: [15, 61, 122], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 5 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  let cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 400;
  cursorY += 18;

  if (shortfall.isShortfallActive) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
    doc.roundedRect(36, cursorY, 523, 52, 6, 6, 'FD');
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(10);
    doc.text(
      `Savings Shortfall Note (${money(shortfall.shortfallAmount)} below target)`,
      48,
      cursorY + 18
    );
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9);
    doc.text(
      shortfall.reasonText.trim() || '(No reason recorded)',
      48,
      cursorY + 36,
      { maxWidth: 495 }
    );
    cursorY += 68;
  }

  // Weekly Meal Plan Table
  autoTable(doc, {
    startY: cursorY,
    head: [['Week', 'Assigned Meal Mode', 'Weekly Total']],
    body: [
      ...meals.weeks.map((w) => [
        `Week ${w.weekIndex}`,
        w.modeName,
        money(w.effectiveTotal),
      ]),
      ['Monthly Rollup', 'Synced to Food Subsection', money(meals.monthlyTotal)],
    ],
    headStyles: { fillColor: [30, 100, 200], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 5 },
    columnStyles: { 2: { halign: 'right' } },
  });

  for (const mode of mealModes) {
    const nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? cursorY) + 18;
    const weeklySum = computeTemplateWeeklyTotal(mode.matrix);
    autoTable(doc, {
      startY: nextY,
      head: [
        [
          `${mode.name} (${money(weeklySum)}/wk)`,
          ...SHORT_DAY_NAMES,
        ],
      ],
      body: MEAL_SLOTS.map(({ key, label }) => [
        label,
        ...[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const v = mode.matrix[mealCellKey(day, key)];
          return v === null || v === undefined ? '-' : money(v);
        }),
      ]),
      headStyles: { fillColor: [15, 61, 122], textColor: 255, fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 4 },
    });
  }

  doc.save(`budget_report_${cycle.startDate}.pdf`);
}

export function downloadJsonBackup(state: PersistedBudgetState): void {
  const payload = {
    ...state,
    exportedAt: new Date().toISOString(),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBrowserDownload(blob, `pfm_budget_backup_${stamp}.json`);
}

export function parseJsonBackup(raw: string): PersistedBudgetState {
  const parsed = JSON.parse(raw);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.cycles) ||
    !Array.isArray(parsed.mealModes) ||
    !parsed.preferences
  ) {
    throw new Error('Invalid backup file format.');
  }
  return parsed as PersistedBudgetState;
}
