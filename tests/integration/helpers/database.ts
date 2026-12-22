import { randomUUID } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { loadConfig } from "../../../src/config.ts";
import { createDb } from "../../../src/db/client.ts";
import type { Database } from "../../../src/db/schema.ts";

export interface TestDatabase {
  db: Kysely<Database>;
  url: string;
  drop: () => Promise<void>;
}

/** An empty database of its own, so test files can run at the same time. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const { DATABASE_URL } = loadConfig(process.env);
  const name = `qd_test_${randomUUID().replaceAll("-", "")}`;
  const admin = createDb(DATABASE_URL);
  await sql`create database ${sql.id(name)}`.execute(admin);

  const url = new URL(DATABASE_URL);
  url.pathname = `/${name}`;
  const db = createDb(url.href);

  return {
    db,
    url: url.href,
    drop: async () => {
      await db.destroy();
      await sql`drop database ${sql.id(name)} with (force)`.execute(admin);
      await admin.destroy();
    },
  };
}
