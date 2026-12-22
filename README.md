# Quote Desk MCP

An MCP server that lets an AI client read a salesperson's sales quotes and submit them for approval, and never approve them. Northwind Supply and all its data are fictional.

> Status: scaffolding. The MCP tools are not implemented yet; see [the plan](docs/PLAN.md).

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
pnpm check
pnpm dev
```

Settings are optional; see [.env.example](.env.example).

## Connecting a client
Not available yet.

## Demo
Not available yet.

## Limitations
No OAuth: the server will use seeded test tokens and is meant for local use only.

## License
[MIT](LICENSE)
