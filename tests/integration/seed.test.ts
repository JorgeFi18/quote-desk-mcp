import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashToken } from "../../src/auth/token.ts";
import { reset } from "../../src/db/reset.ts";
import { seed } from "../../src/db/seed.ts";
import { DEMO_TOKENS } from "../../src/db/seed-data.ts";
import { QUOTE_STATUSES } from "../../src/domain/quote.ts";
import { createTestDatabase, type TestDatabase } from "./helpers/database.ts";

describe("seed", () => {
  let test: TestDatabase;

  beforeAll(async () => {
    test = await createTestDatabase();
  });
  beforeEach(() => reset(test.db));
  afterAll(() => test.drop());

  const counts = async () => {
    const { rows } = await sql<Record<string, bigint>>`
      select
        (select count(*) from salespeople) as salespeople,
        (select count(*) from customers) as customers,
        (select count(*) from invoices) as invoices,
        (select count(*) from quotes) as quotes,
        (select count(*) from quote_items) as quote_items,
        (select count(*) from approval_requests) as approval_requests,
        (select count(*) from api_tokens) as api_tokens
    `.execute(test.db);
    return rows[0];
  };

  const addQuote = () =>
    test.db
      .insertInto("quotes")
      .values({ salesperson_id: 1, customer_id: 1, status: "draft", discount_bps: 0 })
      .returning("id")
      .executeTakeFirstOrThrow();

  it("can run again without duplicating rows", async () => {
    const before = await counts();
    await seed(test.db);
    expect(await counts()).toEqual(before);
  });

  it("does not overwrite changed rows", async () => {
    await test.db
      .updateTable("quotes")
      .set({ status: "pending_approval" })
      .where("id", "=", 1)
      .execute();
    await seed(test.db);
    const quote = await test.db
      .selectFrom("quotes")
      .select("status")
      .where("id", "=", 1)
      .executeTakeFirst();
    expect(quote?.status).toBe("pending_approval");
  });

  it("leaves IDs free for new rows, also after running again", async () => {
    const first = await addQuote();
    await seed(test.db);
    const second = await addQuote();
    expect(first.id).toBe(43);
    expect(second.id).toBe(44);
  });

  it("is restored by a reset", async () => {
    const before = await counts();
    await addQuote();
    await test.db.updateTable("quotes").set({ status: "approved" }).where("id", "=", 1).execute();
    await reset(test.db);
    expect(await counts()).toEqual(before);
    const quote = await test.db
      .selectFrom("quotes")
      .select("status")
      .where("id", "=", 1)
      .executeTakeFirst();
    expect(quote?.status).toBe("draft");
  });

  it("has two salespeople and every status", async () => {
    const quotes = await test.db
      .selectFrom("quotes")
      .select(["status", "salesperson_id"])
      .execute();
    expect(new Set(quotes.map((q) => q.salesperson_id))).toEqual(new Set([1, 2]));
    expect(new Set(quotes.map((q) => q.status))).toEqual(new Set(QUOTE_STATUSES));
  });

  it("has a clean quote, one quote per rule and the Acme quote at 18%", async () => {
    // Thresholds are repeated here on purpose, to check the data independently of the code.
    const { rows } = await sql<{ id: number; broken: string[] }>`
      with totals as (
        select q.id, q.discount_bps, q.customer_id,
          (sum(i.quantity * i.unit_price_cents) * (10000 - q.discount_bps) + 5000)::bigint / 10000 as total,
          sum(i.quantity * i.unit_cost_cents)::bigint as cost
        from quotes q join quote_items i on i.quote_id = q.id
        group by q.id
      )
      select id, array_remove(array[
        case when discount_bps > 1500 then 'discount' end,
        case when total > 0 and (total - cost) * 100 < total * 10 then 'margin' end,
        case when total = 0 then 'zero' end,
        case when total > 2500000 then 'total' end,
        case when exists (
          select from invoices v where v.customer_id = totals.customer_id
            and v.paid_at is null and v.due_date < (now() at time zone 'utc')::date
        ) then 'overdue' end
      ], null) as broken
      from totals where id <= 5 or id = 11 order by id
    `.execute(test.db);
    expect(rows.map((row) => row.broken)).toEqual([
      ["discount"],
      [],
      ["margin"],
      ["total"],
      ["overdue"],
      ["zero"],
    ]);

    const acme = await test.db
      .selectFrom("quotes")
      .innerJoin("customers", "customers.id", "quotes.customer_id")
      .select(["quotes.id", "discount_bps"])
      .where("customers.name", "=", "Acme Corp")
      .execute();
    expect(acme).toEqual([{ id: 1, discount_bps: 1800 }]);
  });

  it("stores only token hashes, including a token without quotes:submit", async () => {
    const stored = await test.db.selectFrom("api_tokens").selectAll().execute();
    const text = JSON.stringify(stored);
    for (const token of Object.values(DEMO_TOKENS)) expect(text).not.toContain(token);
    const readOnly = stored.find((row) => row.token_hash === hashToken(DEMO_TOKENS.aliceReadOnly));
    expect(readOnly?.scopes).toEqual(["quotes:read"]);
  });

  it("records the violations of submitted quotes", async () => {
    const requests = await test.db
      .selectFrom("approval_requests")
      .select(["quote_id", "status", "violations"])
      .orderBy("quote_id")
      .execute();
    expect(requests.map((r) => r.quote_id)).toEqual([6, 7, 8, 27, 28, 29, 30, 31, 39, 40, 41]);
    expect(requests.map((r) => r.status).slice(0, 3)).toEqual(["pending", "approved", "rejected"]);
    expect(requests[0]?.violations).toEqual([
      { rule: "discount_above_limit", actual: 2000, limit: 1500 },
    ]);
  });
});
