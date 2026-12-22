import type { Kysely } from "kysely";
import { z } from "zod";
import { writeAudit } from "../../db/repositories/audit.ts";
import { SUBMIT_ACTION, submitQuote } from "../../db/repositories/submissions.ts";
import type { Database } from "../../db/schema.ts";
import { utcDate } from "../../domain/rules.ts";
import { ToolError } from "../errors.ts";
import { defineTool } from "../tool.ts";
import { describeViolation } from "../violations.ts";
import { id } from "./inputs.ts";

/**
 * The quote ID of a rejected call, only if it looks like a number. Anything else is left out, so
 * that the audit log cannot end up holding a token or free text.
 */
function requestedId(input: unknown): string | null {
  const value = (input as { quote_id?: unknown } | null | undefined)?.quote_id;
  if (typeof value === "number") return String(value).slice(0, 64);
  return typeof value === "string" && /^-?\d{1,20}$/.test(value) ? value : null;
}

export const submitForApprovalTool = (db: Kysely<Database>) =>
  defineTool({
    name: "submit_for_approval",
    title: "Submit quote for approval",
    description:
      "Submit one of your own draft quotes that violates an approval rule, so that a manager can review it. It moves the quote to pending_approval. It does not approve it: no tool can. Safe to repeat: submitting a pending quote returns the same request with already_submitted true.",
    scope: "quotes:submit",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.strictObject({ quote_id: id }),
    audit: ({ outcome, reason, input }, { caller, requestId }) =>
      writeAudit(db, {
        salesperson_id: caller.salespersonId,
        action: SUBMIT_ACTION,
        requested_quote_id: requestedId(input),
        outcome,
        reason,
        request_id: requestId,
      }),
    run: async ({ quote_id }, { caller, requestId }) => {
      const submission = await submitQuote(db, {
        salespersonId: caller.salespersonId,
        quoteId: quote_id,
        requestId,
        today: utcDate(new Date()),
      });

      switch (submission.kind) {
        case "not_found":
          throw new ToolError("QUOTE_NOT_FOUND");
        case "invalid_status":
          throw new ToolError("INVALID_STATUS");
        case "no_approval_required":
          throw new ToolError("NO_APPROVAL_REQUIRED");
      }
      const { request } = submission;
      return {
        quote_id,
        status: "pending_approval",
        already_submitted: submission.kind === "already_submitted",
        approval_request: {
          id: request.id,
          created_at: request.createdAt.toISOString(),
          // As they were when the quote was submitted.
          violations: request.violations.map((violation) => ({
            ...violation,
            message: describeViolation(violation),
          })),
        },
      };
    },
  });
