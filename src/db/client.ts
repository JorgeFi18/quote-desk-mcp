import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { Database } from "./schema.ts";

const INT8 = 20;
const DATE = 1082;

const types: pg.CustomTypesConfig = {
  getTypeParser: (oid, format) => {
    if (oid === INT8) return BigInt;
    // Keep dates as YYYY-MM-DD: pg would otherwise shift them into the local time zone.
    if (oid === DATE) return (value: string) => value;
    return pg.types.getTypeParser(oid, format);
  },
};

export function createDb(connectionString: string): Kysely<Database> {
  const pool = new pg.Pool({ connectionString, types });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
