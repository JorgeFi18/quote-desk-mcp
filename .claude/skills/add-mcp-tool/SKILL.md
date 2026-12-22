---
name: add-mcp-tool
description: Checklist for adding or changing an MCP tool in this project. Use before writing a new tool in src/mcp/tools, or when changing a tool's input, scope or data access.
---

# Add an MCP tool

Read `src/mcp/tools/get-quote.ts` first: it is the pattern to follow. Check that the tool is in a version's `PRD.md` (`docs/*/`); no tool may set a quote to `approved` or `rejected`.

1. **Definition:** one file in `src/mcp/tools/`, built with `defineTool`, added to `quoteTools` in `index.ts`. Never call `server.registerTool` directly.
2. **Scope:** `quotes:read` for reads, `quotes:submit` for submitting.
3. **Input:** `z.strictObject`. Bound every string and number to what PostgreSQL accepts (use `id` from `inputs.ts`).
4. **Ownership:** data access goes in `src/db/repositories/`, and every function takes the salesperson ID from `caller`, never from input. Another salesperson's row is reported exactly like a missing one.
5. **Errors:** throw `ToolError` for expected failures. Add new codes to `src/mcp/errors.ts` with a fixed message. Let anything else throw.
6. **Output:** plain JSON. Convert `bigint` to number. Say the units in the description.
7. **Rules:** business decisions belong in `src/domain/`, with no I/O.
8. **Writes:** audit every attempt by an authenticated caller, allowed or denied. Give `defineTool` an `audit` function for what `run` never sees (missing scope, invalid input, unexpected errors). Inside `run`, change data and audit in one transaction, and return denials from it before throwing `ToolError`, so their audit row is not rolled back. Follow `submit-for-approval.ts` and `repositories/submissions.ts`.
9. **Tests:** integration tests for success, missing scope, invalid input, another salesperson's data and, for writes, the audit row and a repeated call. Add the tool to the exact tool list asserted in `tests/integration/submit.test.ts`.
10. **Docs:** update the README, then run `pnpm check`.
