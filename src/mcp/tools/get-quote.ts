import type { Kysely } from "kysely";
import { z } from "zod";
import { findQuote } from "../../db/repositories/quotes.ts";
import type { Database } from "../../db/schema.ts";
import { evaluateQuote, utcDate } from "../../domain/rules.ts";
import { decideSubmit } from "../../domain/submit.ts";
import { ToolError } from "../errors.ts";
import { defineTool } from "../tool.ts";
import { describeViolation } from "../violations.ts";
import { id } from "./inputs.ts";

export const getQuoteTool = (db: Kysely<Database>) =>
  defineTool({
    name: "get_quote",
    title: "Get quote",
    description:
      "Get one of your own quotes: line items, totals, the approval rules it violates and why it may be waiting. Amounts are USD cents and discounts are basis points (1800 = 18%). requires_approval: at least one rule is violated now. can_submit: the quote is a draft that requires approval, so it can be submitted. approval_request: the latest request, or null if it was never submitted.",
    scope: "quotes:read",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: z.strictObject({ quote_id: id }),
    run: async ({ quote_id }, { caller }) => {
      const quote = await findQuote(db, caller.salespersonId, quote_id);
      if (!quote) throw new ToolError("QUOTE_NOT_FOUND");

      const evaluation = evaluateQuote(
        {
          discountBps: quote.discount_bps,
          items: quote.items.map((item) => ({
            quantity: item.quantity,
            unitPriceCents: item.unit_price_cents,
            unitCostCents: item.unit_cost_cents,
          })),
          unpaidInvoiceDueDates: quote.unpaidInvoiceDueDates,
        },
        utcDate(new Date()),
      );
      const request = quote.approvalRequest;

      return {
        id: quote.id,
        customer: quote.customer,
        status: quote.status,
        discount_bps: quote.discount_bps,
        subtotal_cents: Number(evaluation.subtotalCents),
        discount_cents: Number(evaluation.discountCents),
        total_cents: Number(evaluation.totalCents),
        cost_cents: Number(evaluation.costCents),
        items: quote.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit_price_cents: Number(item.unit_price_cents),
          unit_cost_cents: Number(item.unit_cost_cents),
        })),
        violations: evaluation.violations.map((violation) => ({
          ...violation,
          message: describeViolation(violation),
        })),
        requires_approval: evaluation.requiresApproval,
        can_submit: decideSubmit(quote.status, evaluation.violations) === "submit",
        approval_request: request
          ? { id: request.id, status: request.status, created_at: request.created_at.toISOString() }
          : null,
      };
    },
  });
