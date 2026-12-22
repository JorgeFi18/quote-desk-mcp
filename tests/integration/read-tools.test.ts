import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { hashToken, type Scope } from "../../src/auth/token.ts";
import { reset } from "../../src/db/reset.ts";
import { DEMO_TOKENS, quotes } from "../../src/db/seed-data.ts";
import { createTestDatabase, type TestDatabase } from "./helpers/database.ts";

/** A salesperson with no seeded quotes, for tests that need a known number of them. */
const CARLA = "test-token-carla";
const SUBMIT_ONLY = "test-token-submit-only";

interface Found {
  quotes: { id: number; customer: string; status: string; total_cents: number }[];
  next_after_id: number | null;
}

describe("read tools", () => {
  let test: TestDatabase;
  let server: Server;
  let url: URL;

  beforeAll(async () => {
    test = await createTestDatabase();
    server = createApp({ db: test.db }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`);
  });

  beforeEach(async () => {
    await reset(test.db);
    await test.db
      .insertInto("salespeople")
      .values({ id: 3, name: "Carla", email: "carla@northwind.example" })
      .execute();
    const token = (value: string, salesperson_id: number, scopes: Scope[]) => ({
      token_hash: hashToken(value),
      salesperson_id,
      scopes,
    });
    await test.db
      .insertInto("api_tokens")
      .values([token(CARLA, 3, ["quotes:read"]), token(SUBMIT_ONLY, 1, ["quotes:submit"])])
      .execute();
  });

  afterAll(async () => {
    server.close();
    await test.drop();
  });

  const call = async (name: string, args: object, token: string = DEMO_TOKENS.alice) => {
    const client = new Client({ name: "test", version: "0" });
    const headers = { Authorization: `Bearer ${token}` };
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
    const result = await client.callTool({ name, arguments: args as Record<string, unknown> });
    await client.close();
    const [content] = result.content as { text: string }[];
    return { isError: result.isError ?? false, body: JSON.parse(content?.text ?? "null") };
  };

  const search = async (args: object = {}, token?: string): Promise<Found> => {
    const { isError, body } = await call("search_quotes", args, token);
    expect(isError).toBe(false);
    return body;
  };
  const ids = (found: Found) => found.quotes.map((q) => q.id);

  const get = async (quote_id: number, token?: string) => {
    const { isError, body } = await call("get_quote", { quote_id }, token);
    expect(isError).toBe(false);
    return body;
  };

  /** Adds a one-line quote and returns its ID. */
  const addQuote = async ({
    salesperson = 3,
    customer = 2,
    discount = 0,
    quantity = 1,
    price = 1_000n,
  } = {}) => {
    const { id } = await test.db
      .insertInto("quotes")
      .values({
        salesperson_id: salesperson,
        customer_id: customer,
        status: "draft",
        discount_bps: discount,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    await test.db
      .insertInto("quote_items")
      .values({
        quote_id: id,
        description: "item",
        quantity,
        unit_price_cents: price,
        unit_cost_cents: 0n,
      })
      .execute();
    return id;
  };
  const addQuotes = async (count: number, options?: Parameters<typeof addQuote>[0]) => {
    const added: number[] = [];
    for (let i = 0; i < count; i++) added.push(await addQuote(options));
    return added.reverse();
  };

  it("answers why the Acme quote is stuck", async () => {
    const found = await search({ customer: "acme" });
    expect(found).toEqual({
      quotes: [
        {
          id: 1,
          customer: "Acme Corp",
          status: "draft",
          discount_bps: 1800,
          total_cents: 1_066_000,
        },
      ],
      next_after_id: null,
    });
    expect(await get(1)).toMatchObject({
      status: "draft",
      subtotal_cents: 1_300_000,
      discount_cents: 234_000,
      total_cents: 1_066_000,
      cost_cents: 865_000,
      items: [
        { description: "Laptop 14in", quantity: 10, unit_price_cents: 120_000 },
        { description: "Docking station", quantity: 10, unit_price_cents: 10_000 },
      ],
      violations: [
        {
          rule: "discount_above_limit",
          actual: 1800,
          limit: 1500,
          message: "Discount 18% exceeds the 15% limit.",
        },
      ],
      requires_approval: true,
      can_submit: true,
      approval_request: null,
    });
  });

  it.each([
    [2, false, false, null],
    [5, true, true, null],
    [6, true, false, "pending"],
    [7, true, false, "approved"],
    [8, true, false, "rejected"],
  ])(
    "reports quote %i: requires approval %s, can submit %s, request %s",
    async (id, requires_approval, can_submit, status) => {
      const quote = await get(id);
      expect(quote).toMatchObject({ requires_approval, can_submit });
      expect(quote.approval_request?.status ?? null).toBe(status);
    },
  );

  it("shows each salesperson their own quotes only", async () => {
    const seeded = (salesperson: number) =>
      quotes
        .filter((q) => q.salesperson_id === salesperson)
        .map((q) => q.id)
        .reverse();

    const first = await search();
    const second = await search({ after_id: first.next_after_id });
    expect([...ids(first), ...ids(second)]).toEqual(seeded(1));
    expect(second.next_after_id).toBeNull();
    expect(ids(await search({}, DEMO_TOKENS.bruno))).toEqual(seeded(2));
    expect(ids(await search({ customer: "Stark" }))).toEqual([]);
  });

  it("answers another salesperson's quote exactly like a missing one", async () => {
    const error = async (quote_id: number) => {
      const { isError, body } = await call("get_quote", { quote_id });
      expect(isError).toBe(true);
      const { request_id, ...rest } = body;
      return rest;
    };
    const theirs = await error(9);
    expect(theirs).toEqual({ code: "QUOTE_NOT_FOUND", message: "Quote not found." });
    expect(await error(999_999)).toEqual(theirs);
  });

  it.each([
    ["search_quotes", {}],
    ["get_quote", { quote_id: 1 }],
  ])("requires quotes:read for %s", async (name, args) => {
    const { isError, body } = await call(name, args, SUBMIT_ONLY);
    expect(isError).toBe(true);
    expect(body.code).toBe("FORBIDDEN_SCOPE");
  });

  it.each([
    ["get_quote", {}],
    ["get_quote", { quote_id: 0 }],
    ["get_quote", { quote_id: 2_147_483_648 }],
    ["search_quotes", { status: "sent" }],
    ["search_quotes", { customer: "a\0b" }],
    ["search_quotes", { min_total_cents: 1.5 }],
    ["search_quotes", { after_id: 2_147_483_648 }],
    ["search_quotes", { salesperson_id: 2 }],
  ])("rejects invalid input to %s: %j", async (name, args) => {
    const { isError, body } = await call(name, args);
    expect(isError).toBe(true);
    expect(body.code).toBe("INVALID_INPUT");
  });

  describe("filters", () => {
    it("matches part of the customer name, in any case", async () => {
      expect(ids(await search({ customer: "LOB" }))).toEqual([32, 21, 12, 11, 7, 3, 2]);
    });

    it.each(["%", "_", "\\"])("treats %s in a name literally", async (customer) => {
      expect(ids(await search({ customer }))).toEqual([]);
    });

    it("filters by status and combines filters", async () => {
      expect(ids(await search({ status: "pending_approval" }))).toEqual([28, 27, 6]);
      expect(ids(await search({ status: "draft", customer: "umbrella" }))).toEqual([4]);
    });

    it("includes both ends of a total range", async () => {
      const range = { min_total_cents: 1_066_000, max_total_cents: 1_066_000 };
      expect(ids(await search(range))).toEqual([1]);
      expect(ids(await search({ min_total_cents: 1_066_001, customer: "acme" }))).toEqual([]);
      expect(ids(await search({ max_total_cents: 1_065_999, customer: "acme" }))).toEqual([]);
    });

    it("computes the same totals in SQL as the rules do", async () => {
      await addQuote({ price: 1n, discount: 5000 });
      await addQuote({ price: 3n, discount: 5000 });
      await addQuote({ price: 1n, discount: 5001 });
      await addQuote({ price: 999_999_999_999n, quantity: 7, discount: 3333 });
      await test.db
        .insertInto("quotes")
        .values({ salesperson_id: 3, customer_id: 2, status: "draft", discount_bps: 100 })
        .execute();

      for (const token of [DEMO_TOKENS.alice, DEMO_TOKENS.bruno, CARLA]) {
        const { quotes } = await search({}, token);
        expect(quotes.length).toBeGreaterThan(0);
        for (const quote of quotes) {
          expect((await get(quote.id, token)).total_cents).toBe(quote.total_cents);
        }
      }
    });
  });

  describe("pages", () => {
    it("has no next page with exactly 20 results", async () => {
      const added = await addQuotes(20);
      const found = await search({}, CARLA);
      expect(ids(found)).toEqual(added);
      expect(found.next_after_id).toBeNull();
    });

    it("continues after the 20th of 21 results", async () => {
      const added = await addQuotes(21);
      const first = await search({}, CARLA);
      expect(ids(first)).toEqual(added.slice(0, 20));
      expect(first.next_after_id).toBe(added[19]);

      const last = await search({ after_id: first.next_after_id }, CARLA);
      expect(ids(last)).toEqual(added.slice(20));
      expect(last.next_after_id).toBeNull();
    });

    it("keeps the filters across pages", async () => {
      const matching: number[] = [];
      for (let i = 0; i < 25; i++) {
        matching.unshift(await addQuote({ customer: 1 }));
        await addQuote({ customer: 2 });
      }
      const first = await search({ customer: "acme" }, CARLA);
      const second = await search({ customer: "acme", after_id: first.next_after_id }, CARLA);
      expect([...ids(first), ...ids(second)]).toEqual(matching);
      expect(second.next_after_id).toBeNull();
    });

    it("reveals nothing through another salesperson's after_id", async () => {
      const [mine] = await addQuotes(1);
      const [theirs] = await addQuotes(1, { salesperson: 2 });
      expect(ids(await search({ after_id: theirs }, CARLA))).toEqual([mine]);
    });
  });
});
