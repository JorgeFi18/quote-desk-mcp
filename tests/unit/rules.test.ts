import { describe, expect, it } from "vitest";
import { evaluateQuote, type QuoteFacts, utcDate } from "../../src/domain/rules.ts";

const TODAY = "2026-12-22";

/** One unit, so price and cost are the subtotal and total cost in cents. */
const quote = (price: bigint, cost: bigint, over: Partial<QuoteFacts> = {}): QuoteFacts => ({
  discountBps: 0,
  items: [{ quantity: 1, unitPriceCents: price, unitCostCents: cost }],
  unpaidInvoiceDueDates: [],
  ...over,
});

const broken = (facts: QuoteFacts) => evaluateQuote(facts, TODAY).violations.map((v) => v.rule);

describe("totals", () => {
  it("adds up lines and applies the discount to the subtotal", () => {
    const result = evaluateQuote(
      {
        discountBps: 1000,
        items: [
          { quantity: 3, unitPriceCents: 1_000n, unitCostCents: 600n },
          { quantity: 2, unitPriceCents: 500n, unitCostCents: 100n },
        ],
        unpaidInvoiceDueDates: [],
      },
      TODAY,
    );
    expect(result).toMatchObject({
      subtotalCents: 4_000n,
      discountCents: 400n,
      totalCents: 3_600n,
      costCents: 2_000n,
      requiresApproval: false,
    });
  });

  it.each([
    [1n, 5000, 1n], // 0.5 cents rounds up
    [3n, 5000, 2n], // 1.5 cents rounds up
    [1n, 5001, 0n], // 0.4999 cents rounds down
  ])("rounds a subtotal of %s cents less %i bps to %s", (price, discountBps, total) => {
    expect(evaluateQuote(quote(price, 0n, { discountBps }), TODAY).totalCents).toBe(total);
  });

  it("stays exact beyond the range of a float", () => {
    const price = 9_007_199_254_740_993n;
    expect(evaluateQuote(quote(price, 0n), TODAY).totalCents).toBe(price);
  });
});

describe("discount above 15%", () => {
  it("allows exactly 15%", () => {
    expect(broken(quote(10_000n, 1_000n, { discountBps: 1500 }))).toEqual([]);
  });

  it("flags 15.01%", () => {
    const result = evaluateQuote(quote(10_000n, 1_000n, { discountBps: 1501 }), TODAY);
    expect(result.violations).toEqual([
      { rule: "discount_above_limit", actual: 1501, limit: 1500 },
    ]);
    expect(result.requiresApproval).toBe(true);
  });
});

describe("margin below 10%", () => {
  it("allows exactly 10%", () => {
    expect(broken(quote(10_000n, 9_000n))).toEqual([]);
  });

  it("flags one cent less, and reports it rounded down", () => {
    expect(evaluateQuote(quote(10_000n, 9_001n), TODAY).violations).toEqual([
      { rule: "margin_below_limit", actual: 999, limit: 1000 },
    ]);
  });

  it("is measured on the total after discount", () => {
    expect(broken(quote(10_000n, 8_500n))).toEqual([]);
    expect(broken(quote(10_000n, 8_500n, { discountBps: 1000 }))).toEqual(["margin_below_limit"]);
  });

  it("rounds a negative margin down", () => {
    // (3 - 4) / 3 = -33.33...%
    const [violation] = evaluateQuote(quote(3n, 4n), TODAY).violations;
    expect(violation?.actual).toBe(-3334);
  });
});

describe("total above USD 25,000", () => {
  it("allows exactly USD 25,000", () => {
    expect(broken(quote(2_500_000n, 0n))).toEqual([]);
  });

  it("flags one cent more", () => {
    expect(evaluateQuote(quote(2_500_001n, 0n), TODAY).violations).toEqual([
      { rule: "total_above_limit", actual: 2_500_001, limit: 2_500_000 },
    ]);
  });

  it("is measured after the discount", () => {
    expect(broken(quote(2_600_000n, 0n, { discountBps: 500 }))).toEqual([]);
  });
});

describe("zero total", () => {
  it.each([100n, 0n])("is flagged instead of the margin, with a cost of %s", (cost) => {
    expect(evaluateQuote(quote(0n, cost), TODAY).violations).toEqual([
      { rule: "zero_total", actual: 0, limit: 0 },
    ]);
  });

  it("is flagged next to the discount that caused it", () => {
    expect(broken(quote(10_000n, 100n, { discountBps: 10_000 }))).toEqual([
      "discount_above_limit",
      "zero_total",
    ]);
  });

  it("is not flagged at one cent", () => {
    expect(broken(quote(1n, 0n))).toEqual([]);
  });
});

describe("overdue invoices", () => {
  const dueOn = (...unpaidInvoiceDueDates: string[]) =>
    quote(10_000n, 1_000n, { unpaidInvoiceDueDates });

  it("ignores invoices due today or later", () => {
    expect(broken(dueOn(TODAY, "2027-01-01"))).toEqual([]);
  });

  it("counts invoices due before today", () => {
    expect(evaluateQuote(dueOn("2026-12-21", "2025-12-31", TODAY), TODAY).violations).toEqual([
      { rule: "customer_overdue", actual: 2, limit: 0 },
    ]);
  });

  it("takes the date in UTC", () => {
    expect(utcDate(new Date("2026-12-22T23:30:00-05:00"))).toBe("2026-12-23");
  });
});

describe("combinations", () => {
  it("returns every violated rule", () => {
    const facts = quote(4_000_000n, 3_500_000n, {
      discountBps: 2000,
      unpaidInvoiceDueDates: ["2026-01-01"],
    });
    expect(broken(facts)).toEqual([
      "discount_above_limit",
      "margin_below_limit",
      "total_above_limit",
      "customer_overdue",
    ]);
  });

  it("finds nothing in an empty quote", () => {
    const empty: QuoteFacts = { discountBps: 0, items: [], unpaidInvoiceDueDates: [] };
    expect(broken(empty)).toEqual([]);
  });
});
