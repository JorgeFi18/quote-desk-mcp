import type { Kysely } from "kysely";
import type { Violation } from "../../domain/quote.ts";
import { evaluateQuote } from "../../domain/rules.ts";
import { decideSubmit } from "../../domain/submit.ts";
import type { Database } from "../schema.ts";
import { writeAudit } from "./audit.ts";
import { belongsToAnotherSalesperson, findQuote, quoteFacts } from "./quotes.ts";

export const SUBMIT_ACTION = "submit_for_approval";

export interface ApprovalRequest {
  id: number;
  createdAt: Date;
  violations: Violation[];
}

export type Submission =
  | { kind: "submitted" | "already_submitted"; request: ApprovalRequest }
  | { kind: "not_found" | "invalid_status" | "no_approval_required" };

/**
 * Submits a draft quote for approval. The quote row stays locked while the status change, the
 * approval request and the audit entry are written together. Denials commit their audit entry, so
 * they are returned and not thrown. This is the only code that changes a quote.
 */
export async function submitQuote(
  db: Kysely<Database>,
  {
    salespersonId,
    quoteId,
    requestId,
    today,
  }: { salespersonId: number; quoteId: number; requestId: string; today: string },
): Promise<Submission> {
  return db.transaction().execute(async (trx): Promise<Submission> => {
    const audit = (outcome: "allowed" | "denied", reason: string) =>
      writeAudit(trx, {
        salesperson_id: salespersonId,
        action: SUBMIT_ACTION,
        requested_quote_id: String(quoteId),
        outcome,
        reason,
        request_id: requestId,
      });

    // A concurrent call waits here, and then sees the status this one leaves behind.
    const quote = await findQuote(trx, salespersonId, quoteId, { lock: true });
    if (!quote) {
      const theirs = await belongsToAnotherSalesperson(trx, salespersonId, quoteId);
      await audit("denied", theirs ? "not_owned" : "not_found");
      return { kind: "not_found" };
    }

    const { violations } = evaluateQuote(quoteFacts(quote), today);
    const decision = decideSubmit(quote.status, violations);

    if (decision === "invalid_status" || decision === "no_approval_required") {
      await audit("denied", decision);
      return { kind: decision };
    }

    if (decision === "already_submitted") {
      const pending = quote.approvalRequest;
      if (pending?.status !== "pending") {
        throw new Error(`Quote ${quote.id} is pending but has no pending approval request`);
      }
      await audit("allowed", decision);
      return {
        kind: decision,
        request: { id: pending.id, createdAt: pending.created_at, violations: pending.violations },
      };
    }

    await trx
      .updateTable("quotes")
      .set({ status: "pending_approval", updated_at: new Date() })
      .where("id", "=", quote.id)
      .where("salesperson_id", "=", salespersonId)
      .execute();
    const created = await trx
      .insertInto("approval_requests")
      .values({
        quote_id: quote.id,
        requested_by: salespersonId,
        status: "pending",
        violations: JSON.stringify(violations),
      })
      .returning(["id", "created_at"])
      .executeTakeFirstOrThrow();
    await audit("allowed", "submitted");
    return {
      kind: "submitted",
      request: { id: created.id, createdAt: created.created_at, violations },
    };
  });
}
