import { describe, expect, it } from "vitest";
import { QUOTE_STATUSES, type Violation } from "../../src/domain/quote.ts";
import { decideSubmit } from "../../src/domain/submit.ts";

const violations: Violation[] = [{ rule: "discount_above_limit", actual: 1800, limit: 1500 }];

describe("decideSubmit", () => {
  it("submits a draft that breaks a rule", () => {
    expect(decideSubmit("draft", violations)).toBe("submit");
  });

  it("does not submit a clean draft", () => {
    expect(decideSubmit("draft", [])).toBe("no_approval_required");
  });

  it.each([
    ["pending_approval", "already_submitted"],
    ["approved", "invalid_status"],
    ["rejected", "invalid_status"],
  ] as const)("answers %s with %s, whatever the rules say", (status, decision) => {
    expect(decideSubmit(status, violations)).toBe(decision);
    expect(decideSubmit(status, [])).toBe(decision);
  });

  it("allows the transition from draft only", () => {
    const submittable = QUOTE_STATUSES.filter((s) => decideSubmit(s, violations) === "submit");
    expect(submittable).toEqual(["draft"]);
  });
});
