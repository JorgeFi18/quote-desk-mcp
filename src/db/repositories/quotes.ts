/**
 * Every function takes the salesperson ID and filters by it, so that an unscoped read cannot be
 * written by accident.
 */
import { type Kysely, sql } from "kysely";
import type { QuoteStatus } from "../../domain/quote.ts";
import type { Database } from "../schema.ts";

export const PAGE_SIZE = 20;

export interface QuoteFilters {
  /** Case-insensitive part of the customer name. */
  customer?: string | undefined;
  status?: QuoteStatus | undefined;
  minTotalCents?: bigint | undefined;
  maxTotalCents?: bigint | undefined;
  /** Return quotes after this one, in the newest-first order. */
  afterId?: number | undefined;
}

export async function searchQuotes(
  db: Kysely<Database>,
  salespersonId: number,
  { customer, status, minTotalCents, maxTotalCents, afterId }: QuoteFilters,
) {
  // Same rounding as evaluateQuote: half-up to the cent. A test compares the two.
  const totalCents = sql<bigint>`(
    select div(
      coalesce(sum(i.quantity * i.unit_price_cents), 0) * (10000 - quotes.discount_bps) + 5000,
      10000
    )::bigint
    from quote_items i where i.quote_id = quotes.id
  )`;

  let query = db
    .selectFrom("quotes")
    .innerJoin("customers", "customers.id", "quotes.customer_id")
    .select([
      "quotes.id",
      "quotes.status",
      "quotes.discount_bps",
      "customers.name as customer",
      totalCents.as("total_cents"),
    ])
    .where("quotes.salesperson_id", "=", salespersonId);

  if (customer !== undefined) {
    const literal = customer.replace(/[\\%_]/g, "\\$&");
    query = query.where("customers.name", "ilike", `%${literal}%`);
  }
  if (status !== undefined) query = query.where("quotes.status", "=", status);
  if (minTotalCents !== undefined) query = query.where(totalCents, ">=", minTotalCents);
  if (maxTotalCents !== undefined) query = query.where(totalCents, "<=", maxTotalCents);
  if (afterId !== undefined) query = query.where("quotes.id", "<", afterId);

  // One extra row tells whether there is another page.
  const rows = await query
    .orderBy("quotes.id", "desc")
    .limit(PAGE_SIZE + 1)
    .execute();
  const page = rows.slice(0, PAGE_SIZE);
  return { quotes: page, nextAfterId: rows.length > PAGE_SIZE ? (page.at(-1)?.id ?? null) : null };
}

/** Undefined both for a missing quote and for another salesperson's. */
export async function findQuote(db: Kysely<Database>, salespersonId: number, quoteId: number) {
  const quote = await db
    .selectFrom("quotes")
    .innerJoin("customers", "customers.id", "quotes.customer_id")
    .select([
      "quotes.id",
      "quotes.status",
      "quotes.discount_bps",
      "quotes.customer_id",
      "customers.name as customer",
    ])
    .where("quotes.id", "=", quoteId)
    .where("quotes.salesperson_id", "=", salespersonId)
    .executeTakeFirst();
  if (!quote) return undefined;

  const [items, unpaid, approvalRequest] = await Promise.all([
    db
      .selectFrom("quote_items")
      .select(["description", "quantity", "unit_price_cents", "unit_cost_cents"])
      .where("quote_id", "=", quote.id)
      .orderBy("id")
      .execute(),
    db
      .selectFrom("invoices")
      .select("due_date")
      .where("customer_id", "=", quote.customer_id)
      .where("paid_at", "is", null)
      .execute(),
    db
      .selectFrom("approval_requests")
      .select(["id", "status", "created_at"])
      .where("quote_id", "=", quote.id)
      .orderBy("id", "desc")
      .limit(1)
      .executeTakeFirst(),
  ]);
  return { ...quote, items, unpaidInvoiceDueDates: unpaid.map((i) => i.due_date), approvalRequest };
}
