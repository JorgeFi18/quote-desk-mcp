/**
 * Synthetic demo data for the fictional Northwind Supply.
 * IDs are fixed so that seeding again never duplicates or overwrites a row.
 */
import type { Scope } from "../auth/token.ts";
import type { QuoteStatus, Violation } from "../domain/quote.ts";

/** Fake, public tokens for local use. They are not secrets. */
export const DEMO_TOKENS = {
  alice: "demo-token-alice-not-a-secret",
  aliceReadOnly: "demo-token-alice-readonly-not-a-secret",
  bruno: "demo-token-bruno-not-a-secret",
} as const;

export const salespeople = [
  { id: 1, name: "Alice Moreno", email: "alice@northwind.example" },
  { id: 2, name: "Bruno Vidal", email: "bruno@northwind.example" },
];

export const tokens: { token: string; salesperson_id: number; scopes: Scope[] }[] = [
  { token: DEMO_TOKENS.alice, salesperson_id: 1, scopes: ["quotes:read", "quotes:submit"] },
  { token: DEMO_TOKENS.aliceReadOnly, salesperson_id: 1, scopes: ["quotes:read"] },
  { token: DEMO_TOKENS.bruno, salesperson_id: 2, scopes: ["quotes:read", "quotes:submit"] },
];

export const customers = [
  { id: 1, name: "Acme Corp" },
  { id: 2, name: "Globex" },
  { id: 3, name: "Initech" },
  { id: 4, name: "Umbrella Logistics" },
  { id: 5, name: "Stark Industries" },
];

export const invoices = [
  // Paid late invoice: not overdue.
  {
    id: 1,
    customer_id: 1,
    amount_cents: 420_000n,
    due_date: "2026-03-01",
    paid_at: "2026-03-10T00:00:00Z",
  },
  // Unpaid but not due yet: not overdue.
  { id: 2, customer_id: 2, amount_cents: 150_000n, due_date: "2099-12-31", paid_at: null },
  // Overdue.
  { id: 3, customer_id: 3, amount_cents: 980_000n, due_date: "2026-01-15", paid_at: null },
];

interface SeedQuote {
  id: number;
  salesperson_id: number;
  customer_id: number;
  status: QuoteStatus;
  discount_bps: number;
  /** [description, quantity, unit price in cents, unit cost in cents] */
  items: [string, number, bigint, bigint][];
  /** Recorded on the approval request of quotes that were already submitted. */
  violations?: Violation[];
}

const overDiscount = (actual: number): Violation[] => [
  { rule: "discount_above_limit", actual, limit: 1500 },
];

export const quotes: SeedQuote[] = [
  // The demo quote: only the 18% discount breaks a rule.
  {
    id: 1,
    salesperson_id: 1,
    customer_id: 1,
    status: "draft",
    discount_bps: 1800,
    items: [
      ["Laptop 14in", 10, 120_000n, 80_000n],
      ["Docking station", 10, 10_000n, 6_500n],
    ],
  },
  // Clean.
  {
    id: 2,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 500,
    items: [["Monitor 27in", 5, 30_000n, 22_000n]],
  },
  // Margin only.
  {
    id: 3,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 0,
    items: [["Network switch 48-port", 10, 50_000n, 47_000n]],
  },
  // Total only.
  {
    id: 4,
    salesperson_id: 1,
    customer_id: 4,
    status: "draft",
    discount_bps: 0,
    items: [["Laptop 16in", 30, 100_000n, 70_000n]],
  },
  // Overdue customer only.
  {
    id: 5,
    salesperson_id: 1,
    customer_id: 3,
    status: "draft",
    discount_bps: 0,
    items: [["Monitor 24in", 4, 30_000n, 22_000n]],
  },
  {
    id: 6,
    salesperson_id: 1,
    customer_id: 4,
    status: "pending_approval",
    discount_bps: 2000,
    items: [["Office suite license", 20, 15_000n, 9_000n]],
    violations: overDiscount(2000),
  },
  {
    id: 7,
    salesperson_id: 1,
    customer_id: 2,
    status: "approved",
    discount_bps: 1600,
    items: [["Firewall appliance", 8, 40_000n, 25_000n]],
    violations: overDiscount(1600),
  },
  {
    id: 8,
    salesperson_id: 1,
    customer_id: 4,
    status: "rejected",
    discount_bps: 2500,
    items: [["Firewall appliance", 6, 40_000n, 25_000n]],
    violations: overDiscount(2500),
  },
  // Bruno's quotes, invisible to Alice.
  {
    id: 9,
    salesperson_id: 2,
    customer_id: 5,
    status: "draft",
    discount_bps: 0,
    items: [["Laptop 14in", 3, 120_000n, 80_000n]],
  },
  {
    id: 10,
    salesperson_id: 2,
    customer_id: 5,
    status: "draft",
    discount_bps: 1700,
    items: [["Monitor 27in", 5, 30_000n, 18_000n]],
  },
  // Zero total only: a free item. Added last so that earlier IDs do not move.
  {
    id: 11,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 0,
    items: [["Promotional docking station", 2, 0n, 6_500n]],
  },
];
