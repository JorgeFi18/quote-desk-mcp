import type { Kysely } from "kysely";
import type { Database } from "../../db/schema.ts";
import type { Tool } from "../tool.ts";
import { getQuoteTool } from "./get-quote.ts";
import { searchQuotesTool } from "./search-quotes.ts";
import { submitForApprovalTool } from "./submit-for-approval.ts";

/** Every tool the server offers. */
export const quoteTools = (db: Kysely<Database>): Tool[] => [
  searchQuotesTool(db),
  getQuoteTool(db),
  submitForApprovalTool(db),
];
