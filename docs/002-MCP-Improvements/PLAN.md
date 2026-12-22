# Implementation Plan: Quote Desk MCP, version 2

Source of truth for scope: `PRD.md`. "AC n" refers to its acceptance criteria. Starts after version 1 is released (T7 of its plan).

## Global Definition of Done (every task)
The one in [version 1](../001-MCP-Foundations/PLAN.md) applies. Version 1 tests keep passing.

## Decisions
- No tool, resource, prompt or card can approve or reject a quote.
- The manager sees every salesperson's attempts.
- Tools stay listed for every valid token; scopes are checked on each call.
- Schema changes are new migrations. The version 1 migration is not edited.
- Non-object `arguments` stay a protocol error that is not audited, as in version 1.

## Tasks

### T0. Technical decisions
Depends on: version 1 released
- [ ] ADR (`adr/0003-*`): how a manager is modeled (role, scope, demo token) and why.
- [ ] ADR (`adr/0004-*`): MCP Apps package and pinned version, checked against the SDK in use.
- [ ] Note which of Claude Code, Cursor and Inspector support resources, prompts and MCP Apps.

### T1. Resource and prompt (AC 1, 2)
Depends on: T0
- [ ] `quote-desk://approval-rules`, built from the domain constants.
- [ ] `review_my_drafts` prompt.
- [ ] Tests for both, including an unauthenticated read.
- [ ] Checked by hand in Claude Code and Cursor.

### T2. Manager role (AC 3, 8)
Depends on: T0
- [ ] Migration adds the role and the `audit:read` scope.
- [ ] Seed adds one manager and a demo token.
- [ ] Test upgrades a version 1 database with data in it.

### T3. Audit log tool (AC 3-5)
Depends on: T2
- [ ] `list_audit_log` with filters and `after_id` pages, following the `add-mcp-tool` skill.
- [ ] Tests: every salesperson token is refused, filters, page boundaries, no token data in results.

### T4. Quote card (AC 6, 7)
Depends on: T0
- [ ] Spike first: a minimal card renders in at least one target client.
- [ ] Card for `get_quote`, with no actions that change data.
- [ ] Quote and customer text is escaped; the card loads nothing from outside the server.
- [ ] Tests for the plain result without MCP Apps support.

### T5. Release (AC 9)
Depends on: T1, T3, T4
- [ ] README and `docs/ARCHITECTURE.md` updated.
- [ ] `check-acceptance` run for both versions.
- [ ] Demo from a clean clone, with screenshots of the card.
