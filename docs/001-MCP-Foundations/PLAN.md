# Implementation Plan: Quote Desk MCP

Source of truth for scope: `PRD.md`. "AC n" refers to its acceptance criteria.

## Global Definition of Done (every task)
- Lint, type check and tests pass locally and in CI.
- New behavior has tests, including the failure path.
- No secrets committed.
- Docs updated if behavior or setup changed.
- Diff reviewed by me, not only by an agent.
- One branch and one PR per task; work stops for review after each. I make every commit and open every PR myself; agents only leave uncommitted changes.

## Decisions
### Business rules
- One discount percentage per quote, applied to the item subtotal.
- Total = subtotal - discount. Margin = (total - cost) / total. USD only, no tax.
- Overdue = unpaid invoice with `due_date` before today (UTC).
- Statuses: `draft`, `pending_approval`, `approved`, `rejected`. No tool sets the last two.
- A clean quote stays `draft`.
- A zero total on a quote with items violates its own rule, `zero_total`, and the margin rule is not evaluated. A quote without items violates neither.

### Tool behavior
- All tools are listed for every valid token; scopes are checked on each call.
- `get_quote` returns each violated rule with actual value and limit, plus `requires_approval` and `can_submit`.
- `search_quotes`: partial case-insensitive customer match, status, min/max total. Fixed page size of 20, newest first (`id` descending).
- Pagination is by last item ID: pass `after_id` to get the next page. Results include `next_after_id`, which is null on the last page.
- Resubmitting a pending quote succeeds with the same request and `already_submitted: true`.
- Errors are `{ code, message, request_id }`. Codes: `FORBIDDEN_SCOPE`, `INVALID_INPUT`, `QUOTE_NOT_FOUND`, `INVALID_STATUS`, `NO_APPROVAL_REQUIRED`, `INTERNAL_ERROR`.
- Submit checks, in order: scope, input, existence and ownership, status, rules.

### Audit
- Every `submit_for_approval` call by an identified caller is audited, including invalid input and repeats.
- Missing or invalid tokens get a 401 and a server log line, not an audit row.
- A request whose `arguments` is not an object is a protocol error: the SDK rejects it before any tool runs, so it is not audited.

### Stack
- Node 26 (>= 26.12.1), pnpm, TypeScript strict.
- MCP SDK v2 (`@modelcontextprotocol/server`), specification 2026-07-28, stateless HTTP.
- Express 5, Kysely with `pg`, PostgreSQL 18, Zod 4, Vitest, Biome.
- MIT license.

### Agent setup
- `AGENTS.md` is the single source of agent instructions: commands, layout, domain invariants, security rules, workflow. Kept short; links to docs instead of repeating them.
- `CLAUDE.md` imports it with `@AGENTS.md` and adds only what is specific to Claude Code.
- Hooks in `.claude/settings.json`: Biome formats each file after an edit; type check and unit tests run before the agent finishes a turn that changed code.
- Permissions in `.claude/settings.json` deny agent reads of `.env`.
- Skill `check-acceptance`: maps each acceptance criterion to its tests, runs them and reports gaps.
- Skill `add-mcp-tool`: checklist for a new tool (scope, wrapped input schema, ownership, safe errors, audit for writes, tests).

## Layout
```text
AGENTS.md
CLAUDE.md
.claude/{settings.json,hooks/,skills/}
src/
  domain/   # approval rules, state transitions (no I/O)
  db/       # migrations, seed, repositories
  auth/     # tokens, scopes
  mcp/      # server, tools, error mapping
tests/{unit,integration}/
docs/
  ARCHITECTURE.md             # the whole project
  001-MCP-Foundations/        # PRD.md, PLAN.md, adr/
  002-MCP-Improvements/       # next version
```

## Tasks

### T0. Technical decisions
Depends on: none
- [x] Initial commit on `main` with the existing docs.
- [x] ADR with exact pinned versions: Node, MCP SDK, MCP specification, PostgreSQL.
- [x] ADR recording pnpm, Express, Kysely, Zod, Vitest and Biome, with reasons.
- [x] Node version satisfies both the SDK and MCP Inspector.
- [x] MIT `LICENSE` added.
- [x] `PRD.md` aligned with the decisions above.

### T1. Scaffolding
Depends on: T0
- [x] TypeScript strict mode, lint, format, test runner, folder layout.
- [x] Node pinned in `.nvmrc`, `engines`, Docker and CI. pnpm pinned with `packageManager`.
- [x] `docker compose up` starts app and PostgreSQL with healthchecks, bound to `127.0.0.1`.
- [x] CI runs lint, type check, tests and build as parallel jobs on every PR.
- [x] `.env.example`, `.gitignore`, `README.md` skeleton.
- [x] `AGENTS.md` written; every command in it has been run and works.
- [x] `CLAUDE.md` imports `AGENTS.md`; a new Claude Code session loads both.
- [x] Format and check hooks committed, each tested with a passing and a failing case.
- [x] `.env` read denial tested.
- [x] A clean clone installs and passes all checks.

### T2. Data model and seed (AC 8)
Depends on: T1
- [x] Tables: salespeople, customers, invoices, quotes, quote_items, approval_requests, audit_log, api_tokens.
- [x] Money in integer cents, discount in basis points. Items keep unit price and unit cost.
- [x] Partial unique index allows only one pending approval request per quote.
- [x] Approval requests store a snapshot of the violations at submission.
- [x] Audit log stores the requested quote ID as length-limited text without a foreign key; never tokens or raw input.
- [x] Tokens stored hashed. Demo tokens are clearly fake and documented.
- [x] Seed is repeatable and never overwrites existing rows; `pnpm db:reset` restores the demo state.
- [x] Seed covers two salespeople, one case per rule, one clean quote, every status, a zero-total quote, a token without `quotes:submit`, and the Acme quote at 18% discount.

### T3. Domain rules
Depends on: T1
- [x] Pure function returns totals and all violated rules, using integer math only.
- [x] Unit tests at each boundary: exactly 15%, 10% and USD 25,000 pass; one step beyond violates. Plus overdue invoices, multiple violations and the `zero_total` rule.
- [x] Only `draft` can move to `pending_approval`.

### T4. Server, auth and errors (AC 6)
Depends on: T2
- [x] Spike first: invalid input reaches our code. The SDK validates before the handler, so wrap the schemas; fall back to a low-level `tools/call` handler.
- [x] MCP server over HTTP, reachable from both MCP Inspector and Claude Code.
- [x] Missing or invalid token is rejected with 401.
- [x] Token resolves to a salesperson and scopes.
- [x] One error format for every tool. Raw exception messages never reach the client; a test forces a database error to prove it.

### T5. Read tools (AC 1, 6)
Depends on: T3, T4
- [x] `search_quotes` and `get_quote` with input schemas.
- [x] `search_quotes` pages by `after_id`; tests cover exactly 20 and 21 results, the last page, filters across pages, and an `after_id` owned by another salesperson.
- [x] Require `quotes:read`.
- [x] Repository functions require a salesperson ID.
- [x] Another salesperson's quote returns the same error as a missing one.
- [x] Totals calculated in SQL match the domain function.
- [x] Integration tests against a real PostgreSQL.
- [x] `add-mcp-tool` skill written from the pattern these tools establish.

### T6. Submit and audit (AC 1-5, 7)
Depends on: T5
- [x] `submit_for_approval` requires `quotes:submit` and ownership.
- [x] Quote row is locked; status change, approval request and audit entry share one transaction.
- [x] Business denials commit their audit row. Unexpected failures roll back, then write an `error` audit row separately.
- [x] Repeated and concurrent calls create one request.
- [x] A clean quote returns `NO_APPROVAL_REQUIRED`; approved and rejected quotes return `INVALID_STATUS`.
- [x] Each allowed or denied attempt writes exactly one audit row with the real reason.
- [x] Test proves no tool can reach `approved`.
- [x] `check-acceptance` skill written and run; every criterion covered so far has a test.

### T7. Release (AC 8, 9)
Depends on: T6
- [ ] README: problem, setup, client connection, demo, limitations (including no OAuth).
- [ ] `.mcp.json` example reads the token from an environment variable.
- [ ] `ARCHITECTURE.md` with one diagram.
- [ ] `AGENTS.md` and both skills reviewed against the final code; README explains the agent setup.
- [ ] Demo runs end to end in Claude Code from a clean clone.
- [ ] Short recording or screenshots.
- [ ] Secret scan passes before the repository goes public.
