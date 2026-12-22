/** The only error messages a client ever sees. */
const MESSAGES = {
  FORBIDDEN_SCOPE: "This token does not have the scope required by this tool.",
  INVALID_INPUT: "The input is invalid.",
  QUOTE_NOT_FOUND: "Quote not found.",
  INVALID_STATUS: "The quote cannot be submitted in its current status.",
  NO_APPROVAL_REQUIRED: "The quote violates no rule, so it does not need approval.",
  INTERNAL_ERROR: "Something went wrong. Quote the request_id when reporting it.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

/** An expected failure. `message` is shown to the client, so never build it from internal data. */
export class ToolError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string = MESSAGES[code]) {
    super(message);
    this.code = code;
  }
}
