import {
  localhostHostValidation,
  localhostOriginValidation,
  requireBearerAuth,
} from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from "express";
import type { Kysely } from "kysely";
import { createTokenVerifier } from "./auth/verifier.ts";
import type { Database } from "./db/schema.ts";
import { createHandler } from "./mcp/server.ts";
import type { Tool } from "./mcp/tool.ts";
import { quoteTools } from "./mcp/tools/index.ts";

/** A rejected request has no actor, so it goes to the server log and not to the audit log. */
const logRejected: RequestHandler = (req, res, next) => {
  res.on("finish", () => {
    if (res.statusCode === 401) console.warn(`401 ${req.method} ${req.path} from ${req.ip}`);
  });
  next();
};

/** Without this, Express answers errors with an HTML page that includes the stack trace. */
const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = typeof error?.status === "number" && error.status < 500 ? error.status : 500;
  if (status === 500) console.error("Request failed:", error);
  const [code, message] = status === 500 ? [-32603, "Internal error"] : [-32700, "Parse error"];
  res.status(status).json({ jsonrpc: "2.0", id: null, error: { code, message } });
};

interface AppOptions {
  db: Kysely<Database>;
  /** Replaced only by tests. */
  tools?: Tool[];
}

export function createApp({ db, tools = quoteTools(db) }: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  // The server is for local use: reject other Host and Origin names (DNS rebinding).
  app.use(localhostHostValidation(), localhostOriginValidation());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  const mcp = toNodeHandler(createHandler(tools));
  app.all(
    "/mcp",
    logRejected,
    requireBearerAuth({ verifier: createTokenVerifier(db) }),
    // Parsed only after authentication.
    express.json(),
    (req, res) => void mcp(req, res, req.body),
  );

  app.use(handleError);
  return app;
}
