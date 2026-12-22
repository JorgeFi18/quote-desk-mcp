# Architecture

One Node process serves MCP over HTTP in front of PostgreSQL. It is stateless: every request is authenticated and gets its own server instance bound to the caller.

```mermaid
flowchart TB
  client["AI client<br/>Claude Code, Cursor, Inspector"]
  db[("PostgreSQL<br/>quotes, approval requests, audit log, token hashes")]

  subgraph server["Quote Desk MCP"]
    direction TB
    http["HTTP<br/>Host and Origin checks, bearer token"]
    tool["defineTool<br/>scope, input validation, safe errors"]
    tools["search_quotes · get_quote · submit_for_approval"]
    domain["Domain<br/>approval rules, state transitions, no I/O"]
    repos["Repositories<br/>always filtered by salesperson"]
    http --> tool --> tools
    tools --> domain
    tools --> repos
  end

  client -- "MCP over HTTP" --> http
  http -- "look up token hash" --> db
  repos --> db
```

## Layers
| Folder | Responsibility |
|---|---|
| `src/domain/` | The approval rules and what submitting does. Pure functions, integer math |
| `src/db/` | Migrations, seed and repositories. Every query for quotes takes the salesperson ID |
| `src/auth/` | Token hashing and verification |
| `src/mcp/` | Server, tool wrapper, tools and error messages |

## How a submission works
1. The scope is checked, then the input.
2. One transaction locks the quote row and evaluates the rules.
3. A draft that breaks a rule moves to `pending_approval`, with an approval request holding the violations at that moment, and an audit entry.
4. A refusal commits its own audit entry. An unexpected failure rolls everything back and then records an `error` entry.

## Guarantees and where they are enforced
| Guarantee | Enforced by | Tested in |
|---|---|---|
| No tool approves | No code writes `approved` or `rejected` outside the seed | `tests/integration/submit.test.ts` |
| Own quotes only | Repository functions filter by salesperson | `read-tools.test.ts`, `submit.test.ts` |
| One pending request per quote | Row lock, plus a partial unique index | `submit.test.ts`, `schema.test.ts` |
| No internal details in errors | `defineTool` and the Express error handler | `server.test.ts` |
| Every submit attempt is audited | `defineTool`'s audit hook and the submit transaction | `submit.test.ts` |

## Limits
- **Meant for local use.** Tokens are seeded and do not expire; there is no OAuth, TLS or rate limiting.
- **Malformed calls.** A `tools/call` whose `arguments` is not an object is rejected by the SDK before any tool runs, with the SDK's own message, and is not audited.
- **Audit when the database fails.** A denied call stays denied even if its audit row cannot be written; the failure is only logged. An allowed change cannot happen without its row.

Versions and the reasons for the stack are in the [decision records](001-MCP-Foundations/adr/).
