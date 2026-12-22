import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.ts";

describe("loadConfig", () => {
  it("uses local defaults", () => {
    expect(loadConfig({})).toEqual({ HOST: "127.0.0.1", PORT: 3000 });
  });

  it.each(["abc", "0", "65536", "1.5"])("rejects PORT=%s", (PORT) => {
    expect(() => loadConfig({ PORT })).toThrow();
  });
});
