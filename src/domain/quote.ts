export const QUOTE_STATUSES = ["draft", "pending_approval", "approved", "rejected"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export type RuleCode =
  | "discount_above_limit"
  | "margin_below_limit"
  | "total_above_limit"
  | "customer_overdue"
  | "zero_total";

/** `actual` and `limit` are basis points, cents or an invoice count, depending on the rule (both 0 for a zero total). */
export interface Violation {
  rule: RuleCode;
  actual: number;
  limit: number;
}
