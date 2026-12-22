import type { QuoteStatus, Violation } from "./quote.ts";

export type SubmitDecision =
  "submit" | "already_submitted" | "invalid_status" | "no_approval_required";

/**
 * What submitting a quote for approval should do. Status is checked before the rules.
 * The only transition it allows is `draft` to `pending_approval`.
 */
export function decideSubmit(status: QuoteStatus, violations: Violation[]): SubmitDecision {
  switch (status) {
    case "draft":
      return violations.length > 0 ? "submit" : "no_approval_required";
    case "pending_approval":
      return "already_submitted";
    case "approved":
    case "rejected":
      return "invalid_status";
  }
}
