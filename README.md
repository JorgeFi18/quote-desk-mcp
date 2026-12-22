# Quote Desk MCP

An MCP server that lets an AI client read a salesperson's sales quotes and submit them for approval, and never approve them. Northwind Supply and all its data are fictional.

> Status: the server and authentication work; the MCP tools are not implemented yet. See [the plan](docs/PLAN.md).

## Problem
Salespeople need to know why quotes are stuck and move them forward. Giving an AI client unrestricted API access would let it read other people's data or bypass approval. See [the PRD](docs/PRD.md).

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
Not available yet.

## Limitations
No OAuth: the server will use seeded test tokens and is meant for local use only.

## License
[MIT](LICENSE)
