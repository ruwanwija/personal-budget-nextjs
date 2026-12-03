import {
  BudgetCategory,
  BudgetCategoryType,
  SubsectionItem,
} from '@/domain/types';

export type VarianceStatus = 'onOrUnderBudget' | 'overspent';
export type BudgetThresholdAlert = 'none' | 'warning80' | 'exceeded100';

export interface VarianceMetrics {
  allocated: number;
  actual: number;
  difference: number;
  status: VarianceStatus;
  isOverspent: boolean;
  utilizationRatio: number;
  thresholdAlert: BudgetThresholdAlert;
}

export interface SubsectionNode {
  item: SubsectionItem;
  children: SubsectionNode[];
  isParent: boolean;
  effectiveAllocated: number;
  effectiveActual: number;
  variance: VarianceMetrics;
}

export interface CategoryBudgetSummary {
  id: string;
  name: string;
  type: BudgetCategoryType;
  allocatedAmount: number;
  sortOrder: number;
  subsections: SubsectionNode[];
  subsectionAllocatedTotal: number;
  actualTotal: number;
  variance: VarianceMetrics;
  shareOfIncome: number;
  subsectionAllocationDelta: number;
}

export interface AllocationGuardrail {
  baseSalary: number;
  supplementaryIncome: number;
  totalIncome: number;
  totalCategoryAllocated: number;
  unallocatedBalance: number;
  isOverAllocated: boolean;
  hasUnallocatedBalance: boolean;
}

const EPSILON = 1e-6;

export function validateNonNegative(value: number, fieldName = 'amount'): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a finite number`);
  }
  if (value < 0) {
    throw new Error(`${fieldName} cannot be negative (received ${value})`);
  }
  return value;
}

/**
 * Computes Difference = Allocated - Actual, status, utilization ratio, and
 * 80% / 100% threshold alert state. Rejects negative allocated or actual input.
 */
export function computeVariance(
  allocated: number,
  actual: number
): VarianceMetrics {
  validateNonNegative(allocated, 'allocated');
  validateNonNegative(actual, 'actual');

  const rawDiff = allocated - actual;
  const difference = Math.abs(rawDiff) < EPSILON ? 0 : rawDiff;
  const status: VarianceStatus =
    difference >= 0 ? 'onOrUnderBudget' : 'overspent';

  const utilizationRatio =
    allocated > 0 ? actual / allocated : actual > 0 ? 1 : 0;

  let thresholdAlert: BudgetThresholdAlert = 'none';
  if (allocated > 0 && utilizationRatio >= 1 - EPSILON) {
    thresholdAlert = 'exceeded100';
  } else if (allocated > 0 && utilizationRatio >= 0.8 - EPSILON) {
    thresholdAlert = 'warning80';
  }

  return {
    allocated,
    actual,
    difference,
    status,
    isOverspent: status === 'overspent',
    utilizationRatio,
    thresholdAlert,
  };
}

/**
 * Builds nested parent-child trees where parent nodes automatically aggregate
 * allocated totals, actual amounts, and variances from their children.
 */
export function buildSubsectionHierarchy(
  items: SubsectionItem[]
): SubsectionNode[] {
  const byParent = new Map<string | null, SubsectionItem[]>();
  for (const item of items) {
    const list = byParent.get(item.parentId) ?? [];
    list.push(item);
    byParent.set(item.parentId, list);
  }

  function attach(parentId: string | null): SubsectionNode[] {
    const list = [...(byParent.get(parentId) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    return list.map((item) => {
      const children = attach(item.id);
      const isParent = children.length > 0;
      const effectiveAllocated = isParent
        ? children.reduce((sum, c) => sum + c.effectiveAllocated, 0)
        : item.allocatedAmount;
      const effectiveActual = isParent
        ? children.reduce((sum, c) => sum + c.effectiveActual, 0)
        : item.actualAmount;

      return {
        item,
        children,
        isParent,
        effectiveAllocated,
        effectiveActual,
        variance: computeVariance(effectiveAllocated, effectiveActual),
      };
    });
  }

  return attach(null);
}

export function computeCategorySummaries(
  categories: BudgetCategory[],
  subsections: SubsectionItem[],
  totalIncome: number
): CategoryBudgetSummary[] {
  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => {
      const catSubs = subsections.filter((s) => s.categoryId === cat.id);
      const tree = buildSubsectionHierarchy(catSubs);
      const subsectionAllocatedTotal = tree.reduce(
        (sum, s) => sum + s.effectiveAllocated,
        0
      );
      const actualTotal = tree.reduce((sum, s) => sum + s.effectiveActual, 0);
      return {
        id: cat.id,
        name: cat.name,
        type: cat.categoryType,
        allocatedAmount: cat.allocatedAmount,
        sortOrder: cat.sortOrder,
        subsections: tree,
        subsectionAllocatedTotal,
        actualTotal,
        variance: computeVariance(cat.allocatedAmount, actualTotal),
        shareOfIncome: totalIncome > 0 ? cat.allocatedAmount / totalIncome : 0,
        subsectionAllocationDelta:
          cat.allocatedAmount - subsectionAllocatedTotal,
      };
    });
}

export function computeAllocationGuardrail(
  baseSalary: number,
  supplementaryIncome: number,
  totalCategoryAllocated: number
): AllocationGuardrail {
  const totalIncome = baseSalary + supplementaryIncome;
  const unallocatedBalance = totalIncome - totalCategoryAllocated;
  return {
    baseSalary,
    supplementaryIncome,
    totalIncome,
    totalCategoryAllocated,
    unallocatedBalance,
    isOverAllocated: unallocatedBalance < -0.005,
    hasUnallocatedBalance: unallocatedBalance > 0.005,
  };
}
