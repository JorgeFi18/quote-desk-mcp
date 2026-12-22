import type { Kysely } from "kysely";
import { z } from "zod";
import { PAGE_SIZE, searchQuotes } from "../../db/repositories/quotes.ts";
import type { Database } from "../../db/schema.ts";
import { QUOTE_STATUSES } from "../../domain/quote.ts";
import { defineTool } from "../tool.ts";
import { id } from "./inputs.ts";

const cents = z.number().int().min(0);

export const searchQuotesTool = (db: Kysely<Database>) =>
  defineTool({
    name: "search_quotes",
    title: "Search quotes",
    description: `Search your own sales quotes, newest first, ${PAGE_SIZE} per page. All filters are optional and combine. Amounts are USD cents and discounts are basis points (1800 = 18%). If next_after_id is not null, pass it as after_id to get the next page.`,
    scope: "quotes:read",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: z.strictObject({
      customer: z
        .string()
        .min(1)
        .max(100)
        // PostgreSQL rejects NUL characters.
        .refine((value) => !value.includes("\0"), "must not contain NUL characters")
        .optional()
        .describe("Part of the customer name, in any case"),
      status: z.enum(QUOTE_STATUSES).optional(),
      min_total_cents: cents.optional().describe("Lowest total to include, in USD cents"),
      max_total_cents: cents.optional().describe("Highest total to include, in USD cents"),
      after_id: id.optional().describe("next_after_id of the previous page"),
    }),
    run: async (input, { caller }) => {
      const { quotes, nextAfterId } = await searchQuotes(db, caller.salespersonId, {
        customer: input.customer,
        status: input.status,
        minTotalCents:
          input.min_total_cents === undefined ? undefined : BigInt(input.min_total_cents),
        maxTotalCents:
          input.max_total_cents === undefined ? undefined : BigInt(input.max_total_cents),
        afterId: input.after_id,
      });
      return {
        quotes: quotes.map((quote) => ({ ...quote, total_cents: Number(quote.total_cents) })),
        next_after_id: nextAfterId,
      };
    },
  });
