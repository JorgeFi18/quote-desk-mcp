# PRD: Quote Desk MCP

Status: Draft · Owner: Jorge Figueroa

## Problem
Salespeople at Northwind Supply (a fictional B2B distributor of laptops, monitors, network gear and licenses) need to know why quotes are stuck and move them forward. Giving an AI client unrestricted API access would let it read other people's data or bypass approval.

## Goal
An MCP server that lets an AI client read a salesperson's quotes and submit them for approval, and never approve them.

## Users
- **Salesperson** (MVP): reads and submits their own quotes.
- **Manager** (Project 2): approves or rejects.

## Tools
| Tool | Scope | Behavior |
|---|---|---|
| `search_quotes` | `quotes:read` | Filter by customer, status, total; 20 per page, paged by last item ID |
| `get_quote` | `quotes:read` | Line items, violated rules (actual value and limit), and whether it can be submitted |
| `submit_for_approval` | `quotes:submit` | `draft` to `pending_approval` |

## Approval rules (deterministic)
A quote requires approval if any of these is true:
- Discount > 15%
- Margin < 10%
- Total > USD 25,000
- Customer has overdue invoices
- Total is USD 0 on a quote that has items

Definitions:
- Each quote has one discount percentage, applied to the item subtotal.
- Total = subtotal - discount. Margin = (total - cost) / total. USD only, no tax. A zero total has no margin, so the margin rule does not apply to it.
- An invoice is overdue if it is unpaid and its due date is before today (UTC).

Statuses are `draft`, `pending_approval`, `approved` and `rejected`. A quote that violates no rule stays `draft`.

## Acceptance criteria
1. A salesperson cannot read or submit another salesperson's quote.
2. A token without `quotes:submit` cannot submit.
3. No tool can set a quote to `approved`.
4. Submitting the same quote twice creates one approval request; the second call succeeds and returns the same request.
5. Submitting a quote that violates no rule returns a structured error.
6. Invalid input returns a structured error without internal details.
7. Every write attempt by an authenticated caller, allowed or denied, is written to an audit log. Requests without a valid token are rejected and only logged by the server.
8. `docker compose up` starts the server with seeded synthetic data.
9. The README shows how to connect an MCP client and run the demo.

## Stack
TypeScript, official MCP SDK, PostgreSQL, Docker Compose. Versions and reasons are in `adr/`. HTTP transport with seeded test tokens.

## Out of scope
Web UI, custom agent, email, CRM integration, quote creation or editing, OAuth (documented as a next step).

## Testing
MCP Inspector during development, automated tests in CI (permissions, idempotency, invalid input), Claude Code as the real client for the demo.

## Next steps (after MVP)
- MCP Apps: quote card showing violated rules.
- Project 2: AG-UI between the workflow agent and the manager's approval UI.

## Demo
"Why is the Acme quote stuck?" → "Its 18% discount exceeds the 15% limit." → "Submit it for approval." → `pending_approval`, with an audit entry.
