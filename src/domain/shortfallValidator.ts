import { validateNonNegative } from '@/domain/varianceCalculator';

export interface ShortfallEvaluation {
  allocatedSavings: number;
  actualSavings: number;
  shortfallAmount: number;
  isShortfallActive: boolean;
  hasRecordedActual: boolean;
  reasonText: string;
  canCloseCycle: boolean;
  validationError: string | null;
}

const EPSILON = 1e-6;

export const REQUIRED_SHORTFALL_REASON_MESSAGE =
  'Savings are below your allocated target. Please enter a reason for the shortfall before closing this cycle.';

export function evaluateSavingsShortfall(params: {
  allocatedSavings: number;
  actualSavings: number;
  reasonText: string;
  /** When false (initial cycle state before any savings actual is entered), shortfall stays disabled. */
  hasRecordedActual?: boolean;
}): ShortfallEvaluation {
  const { allocatedSavings, actualSavings, reasonText } = params;
  validateNonNegative(allocatedSavings, 'allocatedSavings');
  validateNonNegative(actualSavings, 'actualSavings');

  const hasRecordedActual =
    params.hasRecordedActual ?? true;

  const rawShortfall = allocatedSavings - actualSavings;
  const isBelowTarget = rawShortfall > EPSILON;
  const isShortfallActive = hasRecordedActual && isBelowTarget;
  const shortfallAmount = isShortfallActive ? rawShortfall : 0;

  if (!isShortfallActive) {
    return {
      allocatedSavings,
      actualSavings,
      shortfallAmount: 0,
      isShortfallActive: false,
      hasRecordedActual,
      reasonText,
      canCloseCycle: true,
      validationError: null,
    };
  }

  const hasReason = reasonText.trim().length > 0;
  return {
    allocatedSavings,
    actualSavings,
    shortfallAmount,
    isShortfallActive: true,
    hasRecordedActual,
    reasonText,
    canCloseCycle: hasReason,
    validationError: hasReason ? null : REQUIRED_SHORTFALL_REASON_MESSAGE,
  };
}
