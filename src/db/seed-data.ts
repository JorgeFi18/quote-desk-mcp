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
  { id: 6, name: "Wayne Enterprises" },
  { id: 7, name: "Hooli" },
  { id: 8, name: "Vandelay Imports" },
  { id: 9, name: "Soylent Foods" },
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
  // Two overdue invoices.
  { id: 4, customer_id: 8, amount_cents: 310_000n, due_date: "2026-02-20", paid_at: null },
  { id: 5, customer_id: 8, amount_cents: 125_000n, due_date: "2026-05-05", paid_at: null },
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

const overTotal = (actual: number): Violation[] => [
  { rule: "total_above_limit", actual, limit: 2_500_000 },
];

/** [unit price, unit cost] in cents. */
const PRODUCTS = {
  laptop14: ["Laptop 14in", 120_000n, 80_000n],
  laptop16: ["Laptop 16in", 150_000n, 105_000n],
  workstation: ["Mobile workstation", 100_000n, 70_000n],
  monitor27: ["Monitor 27in", 30_000n, 22_000n],
  dock: ["Docking station", 10_000n, 6_500n],
  switch48: ["Network switch 48-port", 50_000n, 41_000n],
  accessPoint: ["Wireless access point", 10_000n, 9_000n],
  firewall: ["Firewall appliance", 40_000n, 25_000n],
  license: ["Office suite license", 15_000n, 9_000n],
} as const;

const line = (product: keyof typeof PRODUCTS, quantity: number): SeedQuote["items"][number] => {
  const [description, price, cost] = PRODUCTS[product];
  return [description, quantity, price, cost];
};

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
  // Exactly 15% discount: still clean.
  {
    id: 12,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 1500,
    items: [line("monitor27", 10)],
  },
  // Exactly 10% margin: still clean.
  {
    id: 13,
    salesperson_id: 1,
    customer_id: 7,
    status: "draft",
    discount_bps: 0,
    items: [line("accessPoint", 20)],
  },
  // Exactly USD 25,000: still clean.
  {
    id: 14,
    salesperson_id: 1,
    customer_id: 6,
    status: "draft",
    discount_bps: 0,
    items: [line("workstation", 25)],
  },
  // One rule each.
  {
    id: 15,
    salesperson_id: 1,
    customer_id: 6,
    status: "draft",
    discount_bps: 0,
    items: [line("laptop16", 20)],
  },
  {
    id: 16,
    salesperson_id: 1,
    customer_id: 7,
    status: "draft",
    discount_bps: 1600,
    items: [line("laptop14", 5)],
  },
  {
    id: 17,
    salesperson_id: 1,
    customer_id: 7,
    status: "draft",
    discount_bps: 1000,
    items: [line("switch48", 10)],
  },
  {
    id: 18,
    salesperson_id: 1,
    customer_id: 8,
    status: "draft",
    discount_bps: 0,
    items: [line("dock", 8)],
  },
  // Combinations.
  {
    id: 19,
    salesperson_id: 1,
    customer_id: 8,
    status: "draft",
    discount_bps: 2000,
    items: [line("license", 30)],
  },
  {
    id: 20,
    salesperson_id: 1,
    customer_id: 6,
    status: "draft",
    discount_bps: 2000,
    items: [line("laptop14", 40)],
  },
  {
    id: 21,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 2200,
    items: [line("switch48", 6)],
  },
  {
    id: 22,
    salesperson_id: 1,
    customer_id: 6,
    status: "draft",
    discount_bps: 1000,
    items: [line("switch48", 80)],
  },
  // Discount, margin, total and overdue at once.
  {
    id: 23,
    salesperson_id: 1,
    customer_id: 3,
    status: "draft",
    discount_bps: 3000,
    items: [line("monitor27", 150)],
  },
  // A 100% discount: discount and zero total.
  {
    id: 24,
    salesperson_id: 1,
    customer_id: 7,
    status: "draft",
    discount_bps: 10000,
    items: [line("dock", 1)],
  },
  // Clean, with more than one line.
  {
    id: 25,
    salesperson_id: 1,
    customer_id: 9,
    status: "draft",
    discount_bps: 0,
    items: [line("monitor27", 6), line("dock", 6)],
  },
  {
    id: 26,
    salesperson_id: 1,
    customer_id: 9,
    status: "draft",
    discount_bps: 1200,
    items: [line("license", 50)],
  },
  // Already submitted.
  {
    id: 27,
    salesperson_id: 1,
    customer_id: 9,
    status: "pending_approval",
    discount_bps: 1800,
    items: [line("monitor27", 20)],
    violations: overDiscount(1800),
  },
  {
    id: 28,
    salesperson_id: 1,
    customer_id: 6,
    status: "pending_approval",
    discount_bps: 0,
    items: [line("laptop16", 18)],
    violations: overTotal(2_700_000),
  },
  {
    id: 29,
    salesperson_id: 1,
    customer_id: 7,
    status: "approved",
    discount_bps: 2000,
    items: [line("firewall", 10)],
    violations: overDiscount(2000),
  },
  {
    id: 30,
    salesperson_id: 1,
    customer_id: 6,
    status: "approved",
    discount_bps: 0,
    items: [line("laptop14", 25)],
    violations: overTotal(3_000_000),
  },
  {
    id: 31,
    salesperson_id: 1,
    customer_id: 9,
    status: "rejected",
    discount_bps: 2500,
    items: [line("license", 40)],
    violations: overDiscount(2500),
  },
  {
    id: 32,
    salesperson_id: 1,
    customer_id: 2,
    status: "draft",
    discount_bps: 0,
    items: [line("firewall", 4)],
  },
  // More of Bruno's.
  {
    id: 33,
    salesperson_id: 2,
    customer_id: 6,
    status: "draft",
    discount_bps: 0,
    items: [line("license", 25)],
  },
  {
    id: 34,
    salesperson_id: 2,
    customer_id: 7,
    status: "draft",
    discount_bps: 1900,
    items: [line("laptop16", 4)],
  },
  {
    id: 35,
    salesperson_id: 2,
    customer_id: 5,
    status: "draft",
    discount_bps: 0,
    items: [line("laptop14", 24)],
  },
  {
    id: 36,
    salesperson_id: 2,
    customer_id: 5,
    status: "draft",
    discount_bps: 1500,
    items: [line("firewall", 12)],
  },
  {
    id: 37,
    salesperson_id: 2,
    customer_id: 8,
    status: "draft",
    discount_bps: 0,
    items: [line("monitor27", 12)],
  },
  {
    id: 38,
    salesperson_id: 2,
    customer_id: 9,
    status: "draft",
    discount_bps: 1200,
    items: [line("switch48", 8)],
  },
  {
    id: 39,
    salesperson_id: 2,
    customer_id: 6,
    status: "pending_approval",
    discount_bps: 2100,
    items: [line("firewall", 20)],
    violations: overDiscount(2100),
  },
  {
    id: 40,
    salesperson_id: 2,
    customer_id: 7,
    status: "approved",
    discount_bps: 1700,
    items: [line("license", 60)],
    violations: overDiscount(1700),
  },
  {
    id: 41,
    salesperson_id: 2,
    customer_id: 5,
    status: "rejected",
    discount_bps: 0,
    items: [line("laptop16", 20)],
    violations: overTotal(3_000_000),
  },
  {
    id: 42,
    salesperson_id: 2,
    customer_id: 2,
    status: "draft",
    discount_bps: 800,
    items: [line("dock", 15)],
  },
];
