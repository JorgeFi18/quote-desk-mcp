# Quote Desk MCP

An MCP server that lets an AI client read a salesperson's sales quotes and submit them for approval, and never approve them. Northwind Supply and all its data are fictional.

> Status: all three tools work; release polish is still to come. See [the plan](docs/001-MCP-Foundations/PLAN.md).

## Problem
Salespeople need to know why quotes are stuck and move them forward. Giving an AI client unrestricted API access would let it read other people's data or bypass approval. See [the PRD](docs/001-MCP-Foundations/PRD.md).

## Setup
With Docker:

```sh
docker compose up --build
curl http://127.0.0.1:3000/health
```

For development (Node 26, pnpm):

```sh
nvm use
pnpm install
docker compose up -d db
pnpm check
pnpm dev
```

Settings are optional; see [.env.example](.env.example).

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

## Connecting a client
The server speaks MCP over HTTP at `http://127.0.0.1:3000/mcp` and needs one of the demo tokens above. It only accepts requests addressed to `localhost`.

Claude Code:

```sh
claude mcp add --transport http quote-desk http://127.0.0.1:3000/mcp \
  --header "Authorization: Bearer demo-token-alice-not-a-secret"
```

MCP Inspector:

```sh
npx @modelcontextprotocol/inspector@2.20.0 --cli http://127.0.0.1:3000/mcp --transport http \
  --header "Authorization: Bearer demo-token-alice-not-a-secret" --method tools/list
```

## Demo
Connect as Alice and ask: "Why is the Acme quote stuck?" The client finds it with `search_quotes`, reads it with `get_quote` and can answer that its 18% discount exceeds the 15% limit. Then ask "Submit it for approval": the quote moves to `pending_approval`.

Every submit attempt, allowed or denied, is in the audit log:

```sh
docker compose exec db psql -U quote_desk -d quote_desk \
  -c "select occurred_at, salesperson_id, requested_quote_id, outcome, reason from audit_log order by id desc limit 10"
```

## Limitations
No OAuth: the server will use seeded test tokens and is meant for local use only.

## License
[MIT](LICENSE)
