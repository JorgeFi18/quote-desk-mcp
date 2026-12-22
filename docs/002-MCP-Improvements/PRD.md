# PRD: Quote Desk MCP, version 2 (MCP Improvements)

Status: Draft · Owner: Jorge Figueroa · Builds on [version 1](../001-MCP-Foundations/PRD.md)

## Problem
Version 1 lets a salesperson read and submit quotes, but:
- The approval limits are only visible when a quote breaks one.
- Common questions have to be phrased from scratch each time.
- Nobody can review the audit log without database access.
- Violated rules reach the user only as text.

## Goal
Use more of MCP where it solves one of those problems, without weakening version 1: no tool can approve, and salespeople see only their own quotes.

## Users
- **Salesperson:** as in version 1, plus the new resource, prompt and quote card.
- **Manager:** new. Reviews the audit log. Cannot approve or reject in this version.

## Features
### Approval rules resource
`quote-desk://approval-rules` lists every rule with its current limit, generated from the constants the rules use (`src/domain/rules.ts`). Any authenticated caller can read it.

### Review prompt
`review_my_drafts` guides the client to find the caller's drafts, explain what blocks each one and ask before submitting any. A prompt is guidance for the model, not a control: permissions and rules stay enforced by the tools.

### Audit log for managers
| Tool | Scope | Behavior |
|---|---|---|
| `list_audit_log` | `audit:read` | Read-only. Filter by salesperson, quote ID and outcome; newest first, 20 per page, paged by last item ID |

The manager sees the attempts of every salesperson.

### Quote card (MCP Apps)
`get_quote` can be shown as a card with the totals and violated rules. The card is read-only. Clients without MCP Apps support get the same result as before.

## Acceptance criteria
All version 1 criteria still hold. In addition:
1. The resource shows the same limits the rules enforce.
2. The prompt is listed and names only tools that exist.
3. A token without `audit:read` cannot read the audit log, and no salesperson token has that scope.
4. A manager can list the attempts of every salesperson, filtered and paged.
5. No tool, resource or prompt returns a token or a token hash.
6. `get_quote` works unchanged in a client without MCP Apps support.
7. The card shows the same violations as `get_quote` and cannot change data.
8. An existing version 1 database upgrades without losing data.
9. The README shows how to use each new feature.

## Out of scope
Approving or rejecting quotes, AG-UI (Project 2), OAuth, sales teams, and editing or deleting audit entries.

## Demo
As the manager: "Show me the denied submit attempts." As a salesperson: run `review_my_drafts`, open the Acme quote card and submit it.

## Not included, and why
- **Logging:** deprecated in specification 2026-07-28.
- **Tasks:** an extension for long-running work; every operation here answers at once.
- **Completions and experimental capabilities:** little value for this server.
