import { randomUUID } from "node:crypto";
import type {
  McpServer,
  StandardSchemaWithJSON,
  ToolAnnotations,
} from "@modelcontextprotocol/server";
import type { z } from "zod";
import type { Scope } from "../auth/token.ts";
import type { Caller } from "../auth/verifier.ts";
import { ToolError } from "./errors.ts";

export interface ToolContext {
  caller: Caller;
  requestId: string;
}

/** An attempt that never reached `run`, or that failed in it unexpectedly. */
export interface Rejection {
  outcome: "denied" | "error";
  reason: "missing_scope" | "invalid_input" | "internal_error";
  /** The arguments as received: not validated. */
  input: unknown;
}

interface ToolSpec<S extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  scope: Scope;
  /** Use z.strictObject, so that unknown arguments are rejected. */
  inputSchema: S;
  annotations?: ToolAnnotations;
  run(input: z.output<S>, context: ToolContext): Promise<object>;
  /**
   * Required for tools that write. Records the rejections that `run` cannot see. `run` audits its
   * own outcomes: success, and every ToolError it throws.
   */
  audit?(rejection: Rejection, context: ToolContext): Promise<void>;
}

export interface Tool {
  name: string;
  register(server: McpServer, caller: Caller): void;
}

type Parsed<T> = { raw: unknown } & (
  | { ok: true; data: T }
  | { ok: false; error: ToolError | Error }
);

/**
 * The SDK validates input before calling the handler, and answers with its own text. This wrapper
 * publishes the same JSON Schema but never fails validation: the handler receives the outcome, so
 * scope checks, our error format and (for writes) auditing also apply to invalid input.
 */
export function deferValidation<S extends z.ZodObject>(
  schema: S,
): StandardSchemaWithJSON<unknown, Parsed<z.output<S>>> {
  const standard = schema["~standard"];
  return {
    "~standard": {
      version: 1 as const,
      vendor: "quote-desk",
      jsonSchema: standard.jsonSchema,
      validate: async (value: unknown) => {
        try {
          const result = await schema.safeParseAsync(value);
          if (result.success) return { value: { raw: value, ok: true, data: result.data } };
          const details = result.error.issues
            .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
            .join("; ");
          const error = new ToolError("INVALID_INPUT", `Invalid input. ${details}`);
          return { value: { raw: value, ok: false, error } };
        } catch (error) {
          return { value: { raw: value, ok: false, error: error as Error } };
        }
      },
    },
  };
}

function failure(error: unknown, tool: string, requestId: string) {
  if (!(error instanceof ToolError)) {
    console.error(`Tool ${tool} failed, request ${requestId}:`, error);
  }
  const { code, message } = error instanceof ToolError ? error : new ToolError("INTERNAL_ERROR");
  const text = JSON.stringify({ code, message, request_id: requestId });
  return { isError: true, content: [{ type: "text" as const, text }] };
}

async function record<S extends z.ZodObject>(
  spec: ToolSpec<S>,
  rejection: Rejection,
  context: ToolContext,
) {
  try {
    await spec.audit?.(rejection, context);
  } catch (error) {
    // The caller still gets the original answer: a denied call stays denied.
    console.error(`Audit of ${spec.name} failed, request ${context.requestId}:`, error);
  }
}

/** Every tool is registered through this, so scope checks and safe errors cannot be skipped. */
export function defineTool<S extends z.ZodObject>(spec: ToolSpec<S>): Tool {
  const { name, title, description, scope, annotations } = spec;
  return {
    name,
    register(server, caller) {
      server.registerTool(
        name,
        {
          title,
          description,
          inputSchema: deferValidation(spec.inputSchema),
          ...(annotations && { annotations }),
        },
        async (input) => {
          const context = { caller, requestId: randomUUID() };
          const reject = async (
            outcome: Rejection["outcome"],
            reason: Rejection["reason"],
            error: unknown,
          ) => {
            await record(spec, { outcome, reason, input: input.raw }, context);
            return failure(error, name, context.requestId);
          };

          if (!caller.scopes.includes(scope)) {
            return reject("denied", "missing_scope", new ToolError("FORBIDDEN_SCOPE"));
          }
          if (!input.ok) {
            return input.error instanceof ToolError
              ? reject("denied", "invalid_input", input.error)
              : reject("error", "internal_error", input.error);
          }
          try {
            const result = await spec.run(input.data, context);
            return {
              content: [{ type: "text" as const, text: JSON.stringify(result) }],
              structuredContent: result as Record<string, unknown>,
            };
          } catch (error) {
            // A ToolError from run is an expected answer that run has already audited.
            if (error instanceof ToolError) return failure(error, name, context.requestId);
            return reject("error", "internal_error", error);
          }
        },
      );
    },
  };
}
