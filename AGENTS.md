# Quote Desk MCP

MCP server that lets an AI client read a salesperson's quotes and submit them for approval, and never approve them.

Architecture: `docs/ARCHITECTURE.md`. Each version has its own folder in `docs/` with a `PRD.md` (scope), a `PLAN.md` (tasks and decisions) and `adr/` (versions and reasons):

- `docs/001-MCP-Foundations/`: the MVP.
- `docs/002-MCP-Improvements/`: next version. Do not start it until the MVP release (T7) is done.

## Commands
Node 26 (`nvm use`), pnpm (version pinned in `package.json`).

| Command | What it does |
|---|---|
| `pnpm install` | Install dependencies |
| `docker compose up -d db` | PostgreSQL only; needed by `dev`, `test` and `check` |
| `pnpm dev` | Run the server with reload |
| `pnpm db:reset` | Delete all local data and restore the demo state |
| `pnpm check` | Lint, type check, tests and build, in parallel |
| `pnpm lint` / `pnpm format` | Check / fix with Biome |
| `pnpm typecheck` | `tsc` with no output |
| `pnpm test` / `pnpm test:unit` / `pnpm test:integration` | Vitest |
| `pnpm build` then `pnpm start` | Compile to `dist/` and run it |
| `docker compose up --build` | App and PostgreSQL |

## Layout
- `src/domain/`: approval rules and state transitions. No I/O.
- `src/db/`: migrations, seed, repositories.
- `src/auth/`: tokens and scopes.
- `src/mcp/`: server, tools, error mapping. Use the `add-mcp-tool` skill before adding or changing a tool.
- `tests/unit/`, `tests/integration/`.

## Code conventions
- ESM. Relative imports include the `.ts` extension.
- Only erasable TypeScript syntax: no `enum`, `namespace` or parameter properties (Node runs the sources directly).
- Exact dependency versions.

## Domain invariants
- No tool can set a quote to `approved` or `rejected`.
- Only `draft` can move to `pending_approval`.
- Money is integer cents and discount is basis points. No floating point.
- One pending approval request per quote; resubmitting returns the same one.

## Security rules
- Define every tool with `defineTool` (`src/mcp/tool.ts`): it applies the scope check, the deferred input validation and the safe error format. Never call `server.registerTool` elsewhere.
- Every query for quotes is scoped by salesperson ID.
- Another salesperson's quote looks exactly like a missing one.
- Raw exception messages, stack traces and SQL never reach the client.
- Every submit attempt by an authenticated caller is audited. Never log or store tokens.
- No secrets in the repository. Demo tokens and credentials are clearly fake.

## Workflow
- One task from the current version's `PLAN.md` at a time; stop for review after each.
- Do not commit, push or open pull requests: the owner does. Leave changes uncommitted.
- New behavior needs tests, including the failure path. Update docs when behavior or setup changes.
