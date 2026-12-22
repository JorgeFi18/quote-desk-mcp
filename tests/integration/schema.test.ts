import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../../src/db/migrate.ts";
import { seed } from "../../src/db/seed.ts";
import { createTestDatabase, type TestDatabase } from "./helpers/database.ts";

describe("database constraints", () => {
  let test: TestDatabase;

  beforeAll(async () => {
    test = await createTestDatabase();
    await migrate(test.db);
    await seed(test.db);
  });

  afterAll(() => test.drop());

  it("can be migrated again", async () => {
    await expect(migrate(test.db)).resolves.toBeUndefined();
  });

  it("has no floating point or numeric columns", async () => {
    const { rows } = await sql`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and data_type in ('real', 'double precision', 'numeric', 'money')
    `.execute(test.db);
    expect(rows).toEqual([]);
  });

  const request = (status: "pending" | "approved") =>
    test.db
      .insertInto("approval_requests")
      .values({ quote_id: 2, requested_by: 1, status, violations: "[]" })
      .execute();

  it("allows only one pending approval request per quote", async () => {
    await request("approved");
    await request("pending");
    await expect(request("pending")).rejects.toMatchObject({ code: "23505" });
  });

  it.each([-1, 10001])("rejects a discount of %i basis points", async (discount_bps) => {
    const update = test.db
      .updateTable("quotes")
      .set({ discount_bps })
      .where("id", "=", 1)
      .execute();
    await expect(update).rejects.toMatchObject({ code: "23514" });
  });

  it("limits the length of the audited quote ID, which needs no matching quote", async () => {
    const audit = (requested_quote_id: string) =>
      test.db
        .insertInto("audit_log")
        .values({
          salesperson_id: 1,
          action: "submit_for_approval",
          requested_quote_id,
          outcome: "denied",
          reason: "not_found",
          request_id: "test",
        })
        .execute();
    await expect(audit("no-such-quote")).resolves.toBeDefined();
    await expect(audit("x".repeat(65))).rejects.toMatchObject({ code: "23514" });
  });
});
