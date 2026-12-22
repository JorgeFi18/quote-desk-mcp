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

interface ToolSpec<S extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  scope: Scope;
  /** Use z.strictObject, so that unknown arguments are rejected. */
  inputSchema: S;
  annotations?: ToolAnnotations;
  run(input: z.output<S>, context: ToolContext): Promise<object>;
}

export interface Tool {
  name: string;
  register(server: McpServer, caller: Caller): void;
}

type Parsed<T> = { ok: true; data: T } | { ok: false; error: ToolError | Error };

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
          if (result.success) return { value: { ok: true, data: result.data } };
          const details = result.error.issues
            .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
            .join("; ");
          const error = new ToolError("INVALID_INPUT", `Invalid input. ${details}`);
          return { value: { ok: false, error } };
        } catch (error) {
          return { value: { ok: false, error: error as Error } };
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
          const requestId = randomUUID();
          try {
            if (!caller.scopes.includes(scope)) throw new ToolError("FORBIDDEN_SCOPE");
            if (!input.ok) throw input.error;
            const result = await spec.run(input.data, { caller, requestId });
            return {
              content: [{ type: "text" as const, text: JSON.stringify(result) }],
              structuredContent: result as Record<string, unknown>,
            };
          } catch (error) {
            return failure(error, name, requestId);
          }
        },
      );
    },
  };
}
