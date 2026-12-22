import { describe, expect, it } from "vitest";
import type { Violation } from "../../src/domain/quote.ts";
import { describeViolation } from "../../src/mcp/violations.ts";

describe("describeViolation", () => {
  it.each<[Violation, string]>([
    [
      { rule: "discount_above_limit", actual: 1501, limit: 1500 },
      "Discount 15.01% exceeds the 15% limit.",
    ],
    [
      { rule: "margin_below_limit", actual: -3334, limit: 1000 },
      "Margin -33.34% is below the 10% minimum.",
    ],
    [
      { rule: "total_above_limit", actual: 2_500_001, limit: 2_500_000 },
      "Total USD 25,000.01 exceeds the USD 25,000.00 limit.",
    ],
    [{ rule: "customer_overdue", actual: 1, limit: 0 }, "The customer has 1 overdue invoice."],
    [{ rule: "customer_overdue", actual: 2, limit: 0 }, "The customer has 2 overdue invoices."],
    [{ rule: "zero_total", actual: 0, limit: 0 }, "The quote totals USD 0."],
  ])("describes %j", (violation, message) => {
    expect(describeViolation(violation)).toBe(message);
  });
});
