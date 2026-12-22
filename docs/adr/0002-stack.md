# ADR 0002: Stack

Status: Accepted · Date: 2026-12-21

## Context
The server is small, but its value depends on correct permissions, transactions and idempotency. The stack should keep those visible in the code.

## Decision
| Concern | Choice | Version | Reason |
|---|---|---|---|
| Package manager | pnpm | 12.30.1 | Strict dependency resolution: code cannot import undeclared packages |
| HTTP | Express | 5.3.0 | Official MCP adapter and a documented bearer authentication recipe |
| Database access | Kysely with `pg` | 0.29.10, 8.23.1 | Typed SQL with explicit transactions and row locks |
| Migrations | Kysely migrator | 0.29.10 | Built in, so no extra tool |
| Input schemas | Zod | 4.6.7 | Supported by the SDK; one schema gives validation, types and JSON Schema |
| Tests | Vitest | 5.1.2 | Runs TypeScript directly and test files in parallel |
| Lint and format | Biome | 2.6.11 | One tool and one configuration, fast enough to run after each edit |

## Alternatives
- **Plain `pg`:** fewer abstractions, but row types would be maintained by hand.
- **Drizzle:** its 1.0 release is still in beta.
- **Hono or Fastify:** both have official MCP adapters, but offer nothing this project needs over Express.
- **ESLint with Prettier:** more rules available, but two tools to configure.

## Consequences
- Kysely is below 1.0, so minor upgrades may break and need review.
- The SDK validates tool input before the handler runs, which would skip our audit log and error format. T4 tests a schema wrapper for this, with a low-level `tools/call` handler as the fallback.
