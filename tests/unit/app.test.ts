import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { createDb } from "../../src/db/client.ts";

describe("app", () => {
  let server: Server;
  let url: string;
  // Connects only when queried, which these tests never do.
  const db = createDb("postgres://unused@127.0.0.1:1/unused");

  beforeAll(async () => {
    server = createApp({ db }).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
    return db.destroy();
  });

  it("reports health", async () => {
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("returns 404 for unknown paths", async () => {
    const response = await fetch(`${url}/nope`);
    expect(response.status).toBe(404);
  });
});
