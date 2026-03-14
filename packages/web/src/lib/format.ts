/**
 * Shared formatting utilities — single source of truth for number/currency display.
 */

export function formatCurrency(
  amount: number,
  currency = "USD",
  opts?: { compact?: boolean },
): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: opts?.compact ? 0 : 2,
    maximumFractionDigits: opts?.compact ? 0 : 2,
  }).format(amount);
}

export function formatNumber(amount: number): string {
  return new Intl.NumberFormat("en-US").format(amount);
}
