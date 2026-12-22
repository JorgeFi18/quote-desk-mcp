import type { Violation } from "../domain/quote.ts";

const percent = (bps: number) => `${bps / 100}%`;

const usd = (cents: number) => {
  const whole = Math.trunc(cents / 100).toLocaleString("en-US");
  return `USD ${whole}.${String(cents % 100).padStart(2, "0")}`;
};

/** A sentence the client can repeat to the salesperson. */
export function describeViolation({ rule, actual, limit }: Violation): string {
  switch (rule) {
    case "discount_above_limit":
      return `Discount ${percent(actual)} exceeds the ${percent(limit)} limit.`;
    case "margin_below_limit":
      return `Margin ${percent(actual)} is below the ${percent(limit)} minimum.`;
    case "total_above_limit":
      return `Total ${usd(actual)} exceeds the ${usd(limit)} limit.`;
    case "customer_overdue":
      return `The customer has ${actual} overdue invoice${actual === 1 ? "" : "s"}.`;
    case "zero_total":
      return "The quote totals USD 0.";
  }
}
