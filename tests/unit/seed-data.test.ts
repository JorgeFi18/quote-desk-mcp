import { describe, expect, it } from "vitest";
import { customers, invoices, quotes } from "../../src/db/seed-data.ts";
import { evaluateQuote } from "../../src/domain/rules.ts";

const evaluate = (id: number) => {
  const seeded = quotes.find((q) => q.id === id);
  if (!seeded) throw new Error(`No seeded quote ${id}`);
  return evaluateQuote(
    {
      discountBps: seeded.discount_bps,
      items: seeded.items.map(([, quantity, unitPriceCents, unitCostCents]) => ({
        quantity,
        unitPriceCents,
        unitCostCents,
      })),
      unpaidInvoiceDueDates: invoices
        .filter((i) => i.customer_id === seeded.customer_id && i.paid_at === null)
        .map((i) => i.due_date),
    },
    "2026-12-22",
  );
};

describe("rules on the seeded quotes", () => {
  it.each([
    [1, ["discount_above_limit"]],
    [2, []],
    [3, ["margin_below_limit"]],
    [4, ["total_above_limit"]],
    [5, ["customer_overdue"]],
    [11, ["zero_total"]],
    [12, []],
    [13, []],
    [14, []],
    [15, ["total_above_limit"]],
    [16, ["discount_above_limit"]],
    [17, ["margin_below_limit"]],
    [18, ["customer_overdue"]],
    [19, ["discount_above_limit", "customer_overdue"]],
    [20, ["discount_above_limit", "total_above_limit"]],
    [21, ["discount_above_limit", "margin_below_limit"]],
    [22, ["margin_below_limit", "total_above_limit"]],
    [23, ["discount_above_limit", "margin_below_limit", "total_above_limit", "customer_overdue"]],
    [24, ["discount_above_limit", "zero_total"]],
    [25, []],
    [26, []],
    [32, []],
    [33, []],
    [34, ["discount_above_limit"]],
    [35, ["total_above_limit"]],
    [36, []],
    [37, ["customer_overdue"]],
    [38, ["margin_below_limit"]],
    [42, []],
  ])("quote %i breaks %j", (id, rules) => {
    expect(evaluate(id).violations.map((v) => v.rule)).toEqual(rules);
  });

  it("agrees with the violations recorded for submitted quotes", () => {
    const submitted = quotes.filter((q) => q.violations);
    expect(submitted).not.toHaveLength(0);
    for (const seeded of submitted) {
      expect(evaluate(seeded.id).violations).toEqual(seeded.violations);
    }
  });

  it("keeps the demo quote the only Acme quote", () => {
    const acme = customers.find((c) => c.name === "Acme Corp");
    expect(quotes.filter((q) => q.customer_id === acme?.id).map((q) => q.id)).toEqual([1]);
  });
});
