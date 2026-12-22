# Quote Desk MCP

[![CI](https://github.com/JorgeFi18/quote-desk-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/JorgeFi18/quote-desk-mcp/actions/workflows/ci.yml)

An MCP server that lets an AI client read a salesperson's sales quotes and submit them for approval, and never approve them. Northwind Supply and all its data are fictional.

## Problem
Salespeople need to know why quotes are stuck and move them forward. Giving an AI client unrestricted API access would let it read other people's data or bypass approval.

This server gives the client three narrow tools instead. Permissions, approval rules and auditing are enforced by the server, not by the model's instructions. See [the PRD](docs/001-MCP-Foundations/PRD.md) and [the architecture](docs/ARCHITECTURE.md).

## Quick start
You need Docker.

```sh
git clone https://github.com/JorgeFi18/quote-desk-mcp.git
cd quote-desk-mcp
docker compose up --build -d --wait
claude
```

The repository includes [.mcp.json](.mcp.json), so Claude Code offers to enable the `quote-desk` server. It connects as Alice.

## Demo
Ask:

1. "Why is the Acme quote stuck?" The client uses `search_quotes` and `get_quote`: its 18% discount exceeds the 15% limit.
2. "Submit it for approval." The quote moves to `pending_approval`.

More to try: "Which of my drafts violate more than one rule?", "Why is quote 6 still waiting?" or "Show me quote 9" (it is Bruno's, so it is not found).

Every submit attempt, allowed or denied, is in the audit log:

```sh
docker compose exec db psql -U quote_desk -d quote_desk \
  -c "select occurred_at, salesperson_id, requested_quote_id, outcome, reason from audit_log order by id desc limit 10"
```

### In Cursor
**1. Ask why.** The client searches, reads each draft and explains which rules block it:

<img src="images/mcp-usage-cursor.png" width="600" alt="Cursor listing the drafts that need approval, with the rules each one violates">

**2. Submit.** The client asks for permission before it runs the tool:

<img src="images/tool-pending-to-approve.png" width="600" alt="Cursor asking for permission to run submit_for_approval on quote 22">

**3. Check the result.** The submitted quotes now wait for a manager:

<img src="images/mcp-usage-cursor-2.png" width="600" alt="Cursor confirming that quotes 22 and 23 are pending approval and listing all pending quotes">

## Connecting a client
The server speaks MCP over HTTP at `http://127.0.0.1:3000/mcp` and needs one of the demo tokens below. It only accepts requests addressed to `localhost`.

**Claude Code**, inside this repository: nothing to do. Set `QUOTE_DESK_TOKEN` before starting `claude` to use another token. Elsewhere:

```sh
claude mcp add --transport http quote-desk http://127.0.0.1:3000/mcp \
  --header "Authorization: Bearer demo-token-alice-not-a-secret"
```

**Cursor**, in `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "quote-desk": {
      "url": "http://127.0.0.1:3000/mcp",
      "headers": { "Authorization": "Bearer demo-token-alice-not-a-secret" }
    }
  }
}
```

**MCP Inspector**:

```sh
npx @modelcontextprotocol/inspector@2.20.0 \
  --transport http --server-url http://127.0.0.1:3000/mcp \
  --header "Authorization: Bearer demo-token-alice-not-a-secret"
```

![MCP Inspector connected to quote-desk](images/mcp-inspector.png)

## Demo data
The server creates its tables and seeds synthetic data at startup, without overwriting existing rows. To restore the demo state:

```sh
pnpm db:reset                                  # development
docker compose exec app node dist/db/reset.js  # Docker
```

These tokens are fake and public, for local use only:

| Token | Salesperson | Scopes |
|---|---|---|
| `demo-token-alice-not-a-secret` | Alice | `quotes:read`, `quotes:submit` |
| `demo-token-alice-readonly-not-a-secret` | Alice | `quotes:read` |
| `demo-token-bruno-not-a-secret` | Bruno | `quotes:read`, `quotes:submit` |

## Tools
| Tool | Scope | What it does |
|---|---|---|
| `search_quotes` | `quotes:read` | Your quotes, newest first, 20 per page. Filters: customer, status, total. Pass `next_after_id` back as `after_id` |
| `get_quote` | `quotes:read` | Line items, totals, violated rules, whether it can be submitted and its approval request |
| `submit_for_approval` | `quotes:submit` | Moves your draft to `pending_approval`. Safe to repeat. No tool can approve |

Amounts are USD cents and discounts are basis points (1800 = 18%).

## Development
Node 26 and pnpm.

```sh
nvm use
pnpm install
docker compose up -d db
pnpm check
pnpm dev
```

Settings are optional; see [.env.example](.env.example).

## Working with coding agents
The repository is set up so that an agent works within the same rules as a person:

- [AGENTS.md](AGENTS.md) holds commands, invariants and security rules; [CLAUDE.md](CLAUDE.md) imports it.
- Hooks in `.claude/settings.json` format edited files and run the type check and unit tests before a turn ends. Reading `.env` is denied.
- The `add-mcp-tool` skill is the checklist for new tools; `check-acceptance` maps the PRD's criteria to tests.

## Limitations
- For local use only: no OAuth, TLS or rate limiting. Tokens are seeded, public and do not expire. OAuth is the next step for anything shared.
- No web UI, and no quote creation or editing. No tool approves or rejects.
- Malformed calls and audit failures have edge cases, listed in [the architecture](docs/ARCHITECTURE.md#limits).

Next: [version 2](docs/002-MCP-Improvements/PRD.md) (resources, prompts, a manager's audit view and MCP Apps).

## License
[MIT](LICENSE)
