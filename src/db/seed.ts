import { type Kysely, sql } from "kysely";
import { hashToken } from "../auth/token.ts";
import type { Database } from "./schema.ts";
import * as data from "./seed-data.ts";

const SEEDED_AT = "2026-12-01T12:00:00Z";
const TABLES_WITH_FIXED_IDS = [
  "salespeople",
  "customers",
  "invoices",
  "quotes",
  "quote_items",
  "approval_requests",
];

/** Inserts what is missing and leaves existing rows alone. */
export async function seed(db: Kysely<Database>): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .insertInto("salespeople")
      .values(data.salespeople)
      .onConflict((c) => c.doNothing())
      .execute();
    await trx
      .insertInto("customers")
      .values(data.customers)
      .onConflict((c) => c.doNothing())
      .execute();
    await trx
      .insertInto("invoices")
      .values(data.invoices)
      .onConflict((c) => c.doNothing())
      .execute();
    await trx
      .insertInto("api_tokens")
      .values(data.tokens.map(({ token, ...rest }) => ({ ...rest, token_hash: hashToken(token) })))
      .onConflict((c) => c.doNothing())
      .execute();

    let itemId = 0;
    let requestId = 0;
    for (const { items, violations, ...quote } of data.quotes) {
      // Items and requests are only created together with their quote.
      const inserted = await trx
        .insertInto("quotes")
        .values({ ...quote, created_at: SEEDED_AT, updated_at: SEEDED_AT })
        .onConflict((c) => c.doNothing())
        .returning("id")
        .executeTakeFirst();
      const rows = items.map(([description, quantity, unit_price_cents, unit_cost_cents]) => ({
        id: ++itemId,
        quote_id: quote.id,
        description,
        quantity,
        unit_price_cents,
        unit_cost_cents,
      }));
      if (violations) requestId += 1;
      if (!inserted) continue;

      await trx.insertInto("quote_items").values(rows).execute();
      if (violations) {
        await trx
          .insertInto("approval_requests")
          .values({
            id: requestId,
            quote_id: quote.id,
            requested_by: quote.salesperson_id,
            status:
              quote.status === "pending_approval"
                ? "pending"
                : (quote.status as "approved" | "rejected"),
            violations: JSON.stringify(violations),
            created_at: SEEDED_AT,
          })
          .execute();
      }
    }

    // Explicit IDs do not advance identity sequences, so move them past the seeded rows.
    for (const table of TABLES_WITH_FIXED_IDS) {
      await sql`
        select setval(
          pg_get_serial_sequence(${table}, 'id'),
          greatest(
            (select max(id) from ${sql.table(table)}),
            pg_sequence_last_value(pg_get_serial_sequence(${table}, 'id')::regclass)
          )
        )`.execute(trx);
    }
  });
}
