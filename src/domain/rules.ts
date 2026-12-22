/** The approval rules. Pure functions using integer math only. */
import type { Violation } from "./quote.ts";

export const MAX_DISCOUNT_BPS = 1500;
export const MIN_MARGIN_BPS = 1000;
export const MAX_TOTAL_CENTS = 2_500_000n;

const BPS = 10_000n;

export interface QuoteFacts {
  discountBps: number;
  items: { quantity: number; unitPriceCents: bigint; unitCostCents: bigint }[];
  /** Due dates (YYYY-MM-DD) of the customer's unpaid invoices. */
  unpaidInvoiceDueDates: string[];
}

export interface Evaluation {
  subtotalCents: bigint;
  discountCents: bigint;
  totalCents: bigint;
  costCents: bigint;
  violations: Violation[];
  requiresApproval: boolean;
}

/** The calendar date in UTC, as YYYY-MM-DD. */
export function utcDate(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

/** Margin in basis points, rounded down so that a margin below the limit never displays as the limit. */
function marginBps(totalCents: bigint, costCents: bigint): number {
  const scaled = (totalCents - costCents) * BPS;
  const truncated = scaled / totalCents;
  // bigint division truncates towards zero, which rounds negative margins up.
  return Number(scaled < 0n && scaled % totalCents !== 0n ? truncated - 1n : truncated);
}

export function evaluateQuote(quote: QuoteFacts, today: string): Evaluation {
  let subtotalCents = 0n;
  let costCents = 0n;
  for (const item of quote.items) {
    const quantity = BigInt(item.quantity);
    subtotalCents += quantity * item.unitPriceCents;
    costCents += quantity * item.unitCostCents;
  }
  // The total is what the customer pays, rounded half-up to the cent.
  const totalCents = (subtotalCents * (BPS - BigInt(quote.discountBps)) + BPS / 2n) / BPS;

  const violations: Violation[] = [];
  if (quote.discountBps > MAX_DISCOUNT_BPS) {
    violations.push({
      rule: "discount_above_limit",
      actual: quote.discountBps,
      limit: MAX_DISCOUNT_BPS,
    });
  }
  if (totalCents === 0n) {
    // A zero total has no margin, so it has its own rule. A quote without items is not flagged.
    if (quote.items.length > 0) violations.push({ rule: "zero_total", actual: 0, limit: 0 });
  } else if ((totalCents - costCents) * BPS < totalCents * BigInt(MIN_MARGIN_BPS)) {
    // margin < limit, cross-multiplied so that no division can move the boundary.
    violations.push({
      rule: "margin_below_limit",
      actual: marginBps(totalCents, costCents),
      limit: MIN_MARGIN_BPS,
    });
  }
  if (totalCents > MAX_TOTAL_CENTS) {
    violations.push({
      rule: "total_above_limit",
      actual: Number(totalCents),
      limit: Number(MAX_TOTAL_CENTS),
    });
  }
  // An invoice due today is not overdue yet.
  const overdue = quote.unpaidInvoiceDueDates.filter((dueDate) => dueDate < today).length;
  if (overdue > 0) {
    violations.push({ rule: "customer_overdue", actual: overdue, limit: 0 });
  }

  return {
    subtotalCents,
    discountCents: subtotalCents - totalCents,
    totalCents,
    costCents,
    violations,
    requiresApproval: violations.length > 0,
  };
}
