import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { callerFrom } from "../auth/verifier.ts";
import type { Tool } from "./tool.ts";

/** Stateless: each request gets its own server, bound to the caller of that request. */
export function createHandler(tools: Tool[]) {
  return createMcpHandler(
    ({ authInfo }) => {
      const caller = callerFrom(authInfo);
      const server = new McpServer({ name: "quote-desk", version: "0.1.0" });
      for (const tool of tools) tool.register(server, caller);
      return server;
    },
    { onerror: (error) => console.error("MCP request failed:", error.message) },
  );
}
