import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../../src/app.ts";
import { createDb } from "../../src/db/client.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seed } from "../../src/db/seed.ts";
import { DEMO_TOKENS } from "../../src/db/seed-data.ts";
import { defineTool, type Tool } from "../../src/mcp/tool.ts";
import { createTestDatabase, type TestDatabase } from "./helpers/database.ts";

const listen = async (app: ReturnType<typeof createApp>) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return { server, port, url: new URL(`http://127.0.0.1:${port}/mcp`) };
};

describe("MCP server", () => {
  let test: TestDatabase;
  let server: Server;
  let url: URL;
  let port: number;

  const inputSchema = z.strictObject({ quote_id: z.number().int().positive() });
  const probe = (name: string, scope: "quotes:read" | "quotes:submit", run: () => unknown) =>
    defineTool({
      name,
      title: name,
      description: "test tool",
      scope,
      inputSchema,
      run: async (input, { caller }) => ({ input, caller, extra: await run() }),
    });

  beforeAll(async () => {
    test = await createTestDatabase();
    await migrate(test.db);
    await seed(test.db);
    const tools: Tool[] = [
      probe("read_probe", "quotes:read", () => null),
      probe("submit_probe", "quotes:submit", () => null),
      probe("broken_probe", "quotes:read", () => sql`select * from secret_table`.execute(test.db)),
    ];
    ({ server, port, url } = await listen(createApp({ db: test.db, tools })));
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    server.close();
    await test.drop();
  });

  const connect = async (token: string, mode: "auto" | "legacy" = "auto") => {
    const client = new Client({ name: "test", version: "0" }, { versionNegotiation: { mode } });
    await client.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    );
    return client;
  };

  const call = async (token: string, name: string, args: Record<string, unknown> = {}) => {
    const client = await connect(token);
    const result = await client.callTool({ name, arguments: args });
    await client.close();
    const [content] = result.content as { text: string }[];
    return { isError: result.isError ?? false, text: content?.text ?? "" };
  };

  const post = (headers: Record<string, string>, body = "{}") =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = request(
        { port, host: "127.0.0.1", path: "/mcp", method: "POST", headers },
        (res) => {
          let text = "";
          res.on("data", (chunk) => {
            text += chunk;
          });
          res.on("end", () => resolve({ status: res.statusCode ?? 0, body: text }));
        },
      );
      req.on("error", reject);
      req.end(body);
    });
  const json = { "content-type": "application/json" };
  const authorized = { ...json, authorization: `Bearer ${DEMO_TOKENS.alice}` };

  describe.each([
    ["auto", "2026-07-28"],
    ["legacy", "2025-11-25"],
  ] as const)("%s client", (mode, version) => {
    it(`connects with protocol ${version} and sees every tool`, async () => {
      // Listed even though the token lacks quotes:submit.
      const client = await connect(DEMO_TOKENS.aliceReadOnly, mode);
      expect(client.getNegotiatedProtocolVersion()).toBe(version);
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual(["read_probe", "submit_probe", "broken_probe"]);
      expect(tools[0]?.inputSchema).toMatchObject({
        type: "object",
        required: ["quote_id"],
        additionalProperties: false,
      });
      await client.close();
    });
  });

  it("accepts a server without tools", async () => {
    const empty = await listen(createApp({ db: test.db, tools: [] }));
    const client = new Client({ name: "test", version: "0" });
    const headers = { Authorization: `Bearer ${DEMO_TOKENS.alice}` };
    await client.connect(
      new StreamableHTTPClientTransport(empty.url, { requestInit: { headers } }),
    );
    await client.close();
    empty.server.close();
  });

  it.each([
    [DEMO_TOKENS.alice, 1, ["quotes:read", "quotes:submit"]],
    [DEMO_TOKENS.aliceReadOnly, 1, ["quotes:read"]],
    [DEMO_TOKENS.bruno, 2, ["quotes:read", "quotes:submit"]],
  ])("resolves %s to its salesperson and scopes", async (token, salespersonId, scopes) => {
    const { text } = await call(token, "read_probe", { quote_id: 1 });
    expect(JSON.parse(text)).toMatchObject({
      input: { quote_id: 1 },
      caller: { salespersonId, scopes },
    });
  });

  it.each([
    ["no token", {}],
    ["an unknown token", { authorization: "Bearer not-a-real-token" }],
    ["another scheme", { authorization: `Basic ${DEMO_TOKENS.alice}` }],
  ])("answers 401 to %s and logs it without the token", async (_case, headers) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const response = await post({ ...json, ...headers });
    expect(response.status).toBe(401);
    expect(response.body).not.toMatch(/at |node_modules/);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(String(warn.mock.calls)).not.toContain("not-a-real-token");
    expect(String(warn.mock.calls)).not.toContain(DEMO_TOKENS.alice);
  });

  const expectError = (result: { isError: boolean; text: string }, code: string) => {
    expect(result.isError).toBe(true);
    const error = JSON.parse(result.text);
    expect(Object.keys(error)).toEqual(["code", "message", "request_id"]);
    expect(error.code).toBe(code);
    return error.message as string;
  };

  it("checks the scope before the input", async () => {
    const result = await call(DEMO_TOKENS.aliceReadOnly, "submit_probe", { quote_id: "x" });
    expectError(result, "FORBIDDEN_SCOPE");
  });

  it.each([
    ["a wrong type", { quote_id: "1" }],
    ["an unknown argument", { quote_id: 1, admin: true }],
    ["a missing argument", {}],
  ])("answers %s with INVALID_INPUT", async (_case, args) => {
    const message = expectError(await call(DEMO_TOKENS.alice, "read_probe", args), "INVALID_INPUT");
    expect(message).not.toMatch(/at |node_modules|zod/i);
  });

  it("hides database errors from the client and logs them", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await call(DEMO_TOKENS.alice, "broken_probe", { quote_id: 1 });
    expectError(result, "INTERNAL_ERROR");
    expect(result.text).not.toMatch(/secret_table|relation|select/i);
    expect(String(log.mock.calls)).toContain("secret_table");
  });

  it("hides database errors during authentication", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const unreachable = createDb("postgres://u:p@127.0.0.1:1/x");
    const broken = await listen(createApp({ db: unreachable }));
    const response = await fetch(broken.url, {
      method: "POST",
      headers: authorized,
      body: "{}",
    });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|at /);
    broken.server.close();
    await unreachable.destroy();
    log.mockRestore();
  });

  it("answers malformed JSON without a stack trace", async () => {
    const response = await post(authorized, "{not json");
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error).toEqual({ code: -32700, message: "Parse error" });
  });

  it.each([
    ["Host", { host: "evil.example.com" }],
    ["Origin", { origin: "http://evil.example.com" }],
  ])("rejects a foreign %s header", async (_name, headers) => {
    expect((await post({ ...authorized, ...headers })).status).toBe(403);
  });
});
