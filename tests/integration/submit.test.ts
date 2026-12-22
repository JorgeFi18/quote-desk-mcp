import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.ts";
import { reset } from "../../src/db/reset.ts";
import { DEMO_TOKENS, quotes } from "../../src/db/seed-data.ts";
import { createTestDatabase, type TestDatabase } from "./helpers/database.ts";

describe("submit_for_approval", () => {
  let test: TestDatabase;
  let server: Server;
  let url: URL;

  beforeAll(async () => {
    test = await createTestDatabase();
    server = createApp({ db: test.db }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`);
  });
  beforeEach(() => reset(test.db));
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    server.close();
    await test.drop();
  });

  const connect = async (token: string = DEMO_TOKENS.alice) => {
    const client = new Client({ name: "test", version: "0" });
    const headers = { Authorization: `Bearer ${token}` };
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
    return client;
  };
  const callOn = async (client: Client, name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const [content] = result.content as { text: string }[];
    return { isError: result.isError ?? false, body: JSON.parse(content?.text ?? "null") };
  };
  const submit = async (args: Record<string, unknown>, token?: string) => {
    const client = await connect(token);
    const response = await callOn(client, "submit_for_approval", args);
    await client.close();
    return response;
  };

  /** Everything a submission may change. */
  const state = async () => ({
    quotes: await test.db.selectFrom("quotes").select(["id", "status"]).orderBy("id").execute(),
    requests: await test.db.selectFrom("approval_requests").selectAll().orderBy("id").execute(),
  });
  const statusOf = async (id: number) =>
    (await test.db.selectFrom("quotes").select("status").where("id", "=", id).executeTakeFirst())
      ?.status;
  const requestsFor = async (id: number) =>
    test.db.selectFrom("approval_requests").selectAll().where("quote_id", "=", id).execute();
  const audit = () =>
    test.db
      .selectFrom("audit_log")
      .select(["salesperson_id", "action", "requested_quote_id", "outcome", "reason"])
      .orderBy("id")
      .execute();
  const entry = (
    outcome: string,
    reason: string,
    requested_quote_id: string | null,
    salesperson_id = 1,
  ) => ({
    salesperson_id,
    action: "submit_for_approval",
    requested_quote_id,
    outcome,
    reason,
  });

  it("moves a draft to pending_approval with a request and an audit entry", async () => {
    const { isError, body } = await submit({ quote_id: 1 });
    expect(isError).toBe(false);
    expect(body).toMatchObject({
      quote_id: 1,
      status: "pending_approval",
      already_submitted: false,
      approval_request: {
        violations: [{ rule: "discount_above_limit", actual: 1800, limit: 1500 }],
      },
    });
    expect(await statusOf(1)).toBe("pending_approval");
    expect(await requestsFor(1)).toMatchObject([
      {
        id: body.approval_request.id,
        status: "pending",
        requested_by: 1,
        violations: [{ rule: "discount_above_limit", actual: 1800, limit: 1500 }],
      },
    ]);
    expect(await audit()).toEqual([entry("allowed", "submitted", "1")]);
  });

  it("returns the same request when repeated", async () => {
    const first = await submit({ quote_id: 1 });
    const second = await submit({ quote_id: 1 });
    expect(second.isError).toBe(false);
    expect(second.body).toEqual({ ...first.body, already_submitted: true });
    expect(await requestsFor(1)).toHaveLength(1);
    expect(await audit()).toEqual([
      entry("allowed", "submitted", "1"),
      entry("allowed", "already_submitted", "1"),
    ]);
  });

  it("creates one request from simultaneous calls", async () => {
    const clients = await Promise.all(Array.from({ length: 8 }, () => connect()));
    const responses = await Promise.all(
      clients.map((client) => callOn(client, "submit_for_approval", { quote_id: 1 })),
    );
    await Promise.all(clients.map((client) => client.close()));

    expect(responses.filter((r) => r.isError)).toEqual([]);
    expect(responses.filter((r) => !r.body.already_submitted)).toHaveLength(1);
    expect(new Set(responses.map((r) => r.body.approval_request.id)).size).toBe(1);
    expect(await requestsFor(1)).toHaveLength(1);
    expect((await audit()).map((row) => row.reason).sort()).toEqual([
      ...Array(7).fill("already_submitted"),
      "submitted",
    ]);
  });

  it.each([
    ["a token without quotes:submit", 1, "FORBIDDEN_SCOPE", "missing_scope"],
    ["a clean quote", 12, "NO_APPROVAL_REQUIRED", "no_approval_required"],
    ["an approved quote", 29, "INVALID_STATUS", "invalid_status"],
    ["a rejected quote", 31, "INVALID_STATUS", "invalid_status"],
    ["another salesperson's quote", 34, "QUOTE_NOT_FOUND", "not_owned"],
    ["a missing quote", 999_999, "QUOTE_NOT_FOUND", "not_found"],
  ])("refuses %s, changes nothing and audits why", async (_case, quote_id, code, reason) => {
    const before = await state();
    const token = reason === "missing_scope" ? DEMO_TOKENS.aliceReadOnly : DEMO_TOKENS.alice;
    const { isError, body } = await submit({ quote_id }, token);
    expect(isError).toBe(true);
    expect(body.code).toBe(code);
    expect(await state()).toEqual(before);
    expect(await audit()).toEqual([entry("denied", reason, String(quote_id))]);
  });

  it("answers another salesperson's quote exactly like a missing one", async () => {
    const answer = async (quote_id: number) => {
      const { request_id, ...rest } = (await submit({ quote_id })).body;
      return rest;
    };
    expect(await answer(34)).toEqual(await answer(999_999));
  });

  it.each([
    [{}, null],
    [{ quote_id: 0 }, "0"],
    [{ quote_id: -1 }, "-1"],
    [{ quote_id: 1.5 }, "1.5"],
    [{ quote_id: "1" }, "1"],
    [{ quote_id: "1\0" }, null],
    [{ quote_id: DEMO_TOKENS.alice }, null],
    [{ quote_id: { nested: "text" } }, null],
    [{ quote_id: 1, status: "approved" }, "1"],
  ])("audits invalid input %j without keeping free text", async (args, requested) => {
    const before = await state();
    const { body } = await submit(args);
    expect(body.code).toBe("INVALID_INPUT");
    expect(await state()).toEqual(before);
    expect(await audit()).toEqual([entry("denied", "invalid_input", requested)]);
  });

  it("checks the scope before the input, and audits it as such", async () => {
    const { body } = await submit({ quote_id: "x" }, DEMO_TOKENS.aliceReadOnly);
    expect(body.code).toBe("FORBIDDEN_SCOPE");
    expect(await audit()).toEqual([entry("denied", "missing_scope", null)]);
  });

  it.each([
    ["the approval request", "approval_requests", "true"],
    ["the audit entry", "audit_log", "new.outcome = 'allowed'"],
  ])("rolls everything back if writing %s fails", async (_case, table, condition) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await sql`
      create function fail() returns trigger language plpgsql
      as 'begin raise exception ''forced failure''; end'
    `.execute(test.db);
    await sql`
      create trigger fail before insert on ${sql.table(table)}
      for each row when (${sql.raw(condition)}) execute function fail()
    `.execute(test.db);
    const before = await state();

    const { body } = await submit({ quote_id: 1 });

    expect(body.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("forced failure");
    expect(await state()).toEqual(before);
    expect(await audit()).toEqual([entry("error", "internal_error", "1")]);
  });

  it("does not audit reads, or calls without a valid token", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(submit({ quote_id: 1 }, "not-a-token")).rejects.toThrow();
    const client = await connect();
    await callOn(client, "search_quotes", {});
    await callOn(client, "get_quote", { quote_id: 1 });
    await client.close();
    expect(await audit()).toEqual([]);
  });

  it("offers no tool that can approve or reject a quote", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    await client.close();
    expect(tools.map((t) => t.name)).toEqual(["search_quotes", "get_quote", "submit_for_approval"]);

    const decided = async () => {
      const { quotes: all, requests } = await state();
      return {
        quotes: all.filter((q) => q.status === "approved" || q.status === "rejected"),
        requests: requests.filter((r) => r.status !== "pending"),
      };
    };
    const before = await decided();

    for (const token of [DEMO_TOKENS.alice, DEMO_TOKENS.bruno]) {
      const caller = await connect(token);
      await callOn(caller, "search_quotes", { status: "approved" });
      for (const { id } of quotes) {
        await callOn(caller, "get_quote", { quote_id: id });
        await callOn(caller, "submit_for_approval", { quote_id: id, status: "approved" });
        await callOn(caller, "submit_for_approval", { quote_id: id });
      }
      await caller.close();
    }
    expect(await decided()).toEqual(before);
  }, 30_000);
});
