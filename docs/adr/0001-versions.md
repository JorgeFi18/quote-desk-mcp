# ADR 0001: Pinned versions

Status: Accepted · Date: 2026-12-21

## Context
The project must run the same way on a clean clone, in Docker and in CI. The Node version must satisfy both the MCP SDK and MCP Inspector.

## Decision
| Component | Version | Constraint |
|---|---|---|
| Node.js | 26.13.0 | SDK needs >= 20; Inspector 2.20.0 needs ^22.23.4, ^24.22.1 or >= 26.12.1 |
| pnpm | 12.30.1 | Pinned with `packageManager` |
| TypeScript | 7.1.2 | With `@types/node` 26.6.12 |
| MCP specification | 2026-07-28 | Current revision |
| `@modelcontextprotocol/server` | 2.6.0 | Implements the 2026-07-28 specification |
| `@modelcontextprotocol/express` | 2.0.3 | Needs server ^2.6.0 and Express 4.18+ or 5 |
| `@modelcontextprotocol/node` | 2.1.3 | Needs server ^2.6.0 |
| `@modelcontextprotocol/client` | 2.6.0 | Tests only |
| MCP Inspector | 2.20.0 | Development only |
| PostgreSQL | 18.7 | Docker image `postgres:18.7-alpine` |

Direct dependencies use exact versions, and the lockfile is committed.

## Alternatives
- **Node 24:** also an LTS line, but support ends in April 2028. Node 26 is LTS since October 2026 and supported until April 2029.
- **MCP SDK v1:** has more published examples, but its maintainers promise fixes only for at least six months after v2's release on 2026-07-27.

## Consequences
- The 2026-07-28 specification removes protocol sessions, so the server keeps no state between requests.
- Clients on 2025 protocol versions are served by the SDK's default stateless fallback. T4 verifies this with Claude Code and Inspector.
- Upgrades are deliberate: change the version, run all checks and update this table.
