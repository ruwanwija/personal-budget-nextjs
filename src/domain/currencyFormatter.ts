import { CurrencyFormatStyle } from '@/domain/types';

export const CURRENCY_STYLES: {
  key: CurrencyFormatStyle;
  label: string;
  example: string;
}[] = [
  { key: 'slash_equals', label: 'Sri Lankan Short (72,000/=)', example: '72,000/=' },
  { key: 'lkr_decimal', label: 'LKR Standard (LKR 72,000.00)', example: 'LKR 72,000.00' },
  { key: 'usd_decimal', label: 'USD Standard ($72,000.00)', example: '$72,000.00' },
];

const intFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const decFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(
  amount: number,
  style: CurrencyFormatStyle = 'slash_equals',
  options?: { showPlusSign?: boolean }
): string {
  const normalized = Math.abs(amount) < 0.005 ? 0 : amount;
  const isNegative = normalized < 0;
  const absVal = Math.abs(normalized);
  const sign = isNegative
    ? '-'
    : options?.showPlusSign && normalized > 0
      ? '+'
      : '';

  switch (style) {
    case 'slash_equals': {
      const isWhole = Math.abs(absVal - Math.round(absVal)) < 0.005;
      const body = isWhole
        ? intFormatter.format(Math.round(absVal))
        : decFormatter.format(absVal);
      return `${sign}${body}/=`;
    }
    case 'lkr_decimal':
      return `${sign}LKR ${decFormatter.format(absVal)}`;
    case 'usd_decimal':
      return `${sign}$${decFormatter.format(absVal)}`;
  }
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0.0%';
  return `${(ratio * 100).toFixed(1)}%`;
}

/**
 * Sanitizes string input for Allocated/Actual fields, rejecting negative signs
 * and non-numeric characters while permitting up to 2 decimal places.
 */
export function sanitizeNonNegativeNumericInput(raw: string): string | null {
  if (raw === '') return '';
  if (/^\d*(?:\.\d{0,2})?$/.test(raw)) {
    return raw;
  }
  return null;
}

export function parseNonNegativeNumber(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}
