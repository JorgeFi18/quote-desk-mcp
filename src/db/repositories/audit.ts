import type { Insertable, Kysely } from "kysely";
import type { Database } from "../schema.ts";

export async function writeAudit(
  db: Kysely<Database>,
  entry: Omit<Insertable<Database["audit_log"]>, "id" | "occurred_at">,
): Promise<void> {
  await db.insertInto("audit_log").values(entry).execute();
}
