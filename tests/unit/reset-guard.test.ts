import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "../../src/db/reset.ts";

describe("assertLocalDatabase", () => {
  it.each(["127.0.0.1", "localhost", "[::1]", "db"])("allows %s", (host) => {
    expect(() => assertLocalDatabase(`postgres://u:p@${host}:5432/x`)).not.toThrow();
  });

  it.each([
    "postgres://u:p@db.example.com:5432/x",
    "postgres://u:p@localhost:5432/x?host=db.example.com",
  ])("refuses %s", (url) => {
    expect(() => assertLocalDatabase(url)).toThrow("Refusing");
  });
});
