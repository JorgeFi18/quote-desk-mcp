@AGENTS.md

## Claude Code
- Hooks in `.claude/settings.json` format edited files with Biome, and run the type check and unit tests before you finish a turn that changed code. They need `pnpm install` to have run.
- Reading `.env` is denied on purpose. Use `.env.example` to see the variables.
