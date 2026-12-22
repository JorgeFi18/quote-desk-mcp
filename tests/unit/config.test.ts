import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.ts";

describe("loadConfig", () => {
  it("uses local defaults", () => {
    expect(loadConfig({})).toEqual({
      HOST: "127.0.0.1",
      PORT: 3000,
      DATABASE_URL: "postgres://quote_desk:quote_desk_local@127.0.0.1:5432/quote_desk",
    });
  });

  it.each(["abc", "0", "65536", "1.5"])("rejects PORT=%s", (PORT) => {
    expect(() => loadConfig({ PORT })).toThrow();
  });

  it("rejects a non-PostgreSQL DATABASE_URL", () => {
    expect(() => loadConfig({ DATABASE_URL: "http://localhost/x" })).toThrow();
  });
});
