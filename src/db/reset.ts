/** `pnpm db:reset`: deletes all data and restores the demo state. */
import { pathToFileURL } from "node:url";
import { type Kysely, sql } from "kysely";
import { loadConfig } from "../config.ts";
import { createDb } from "./client.ts";
import { migrate } from "./migrate.ts";
import type { Database } from "./schema.ts";
import { seed } from "./seed.ts";

const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]", "db"];

export function assertLocalDatabase(connectionString: string): void {
  const url = new URL(connectionString);
  // pg lets a `host` query parameter override the hostname.
  const host = url.searchParams.get("host") ?? url.hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(`Refusing to reset a database on "${host}": only local databases are allowed.`);
  }
}

export async function reset(db: Kysely<Database>): Promise<void> {
  await sql`drop schema public cascade`.execute(db);
  await sql`create schema public`.execute(db);
  await migrate(db);
  await seed(db);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { DATABASE_URL } = loadConfig(process.env);
  assertLocalDatabase(DATABASE_URL);
  const db = createDb(DATABASE_URL);
  try {
    await reset(db);
    console.log("Database reset to the demo state.");
  } finally {
    await db.destroy();
  }
}
