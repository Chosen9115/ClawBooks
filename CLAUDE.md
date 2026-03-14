# ClawBooks — AI Agent Accountant

A monorepo containing the ClawBooks AI accounting agent: beancount + Claude + Next.js web dashboard.

## Architecture

```
User (Browser)  →  Next.js Web App (localhost:3100)  →  @clawbooks/core
User (Terminal)  →  Ink CLI                           →  @clawbooks/core
                                                            ↓
                                                     .beancount files (source of truth)
                                                     bean-check (validation gatekeeper)
                                                     bean-query (BQL queries)
                                                     Claude API (AI agent)
```

### Core Principle: bean-check is the gatekeeper
Every time the agent writes to a .beancount file, it MUST run `bean-check`
before considering the operation successful. If bean-check fails, the agent
must fix the entry and retry. This is non-negotiable.

## Monorepo Structure

```
packages/
  core/           @clawbooks/core — beancount engine, agent, import pipeline
  cli/            @clawbooks/cli — terminal interface (ink + commander)
  web/            @clawbooks/web — Next.js 15 dashboard (localhost:3100)
  create-clawbooks/  npx create-clawbooks installer (future)
```

## Tech Stack

- **Runtime**: Node.js 22+ / TypeScript / pnpm workspaces / turborepo
- **AI**: @anthropic-ai/sdk (Claude API)
- **CLI**: ink (React for terminals) + commander
- **Web**: Next.js 15 + Tailwind CSS + shadcn/ui + Recharts
- **Accounting**: beancount + fava (Python, installed via pip)
- **Testing**: vitest
- **Validation**: bean-check (runs after every write)

## Commands

```bash
# Development
pnpm dev                          # Run all packages in dev mode
pnpm dev:web                      # Run web dashboard only (localhost:3100)
pnpm dev:cli                      # Run CLI in dev mode
pnpm build                        # Build all packages
pnpm test                         # Run all tests
pnpm check                        # TypeScript type check all packages

# Per-package
pnpm --filter @clawbooks/core test      # Core tests only
pnpm --filter @clawbooks/core test:unit # Unit tests only
pnpm --filter @clawbooks/web dev        # Web dev server
pnpm --filter @clawbooks/cli dev        # CLI dev mode
```

## Testing Strategy

- **Unit tests** in `packages/core/tests/unit/` — parser, writer, validator, CSV, dedup
- **Integration tests** in `packages/core/tests/integration/` — round-trip, import pipeline
- **E2E tests** in `packages/core/tests/e2e/` — agent tool execution
- bean-check/bean-query tests are skipped if beancount is not installed

## Key Design Decisions

1. **Beancount files as source of truth** — no database, git versioning is free
2. **bean-check as gatekeeper** — the agent cannot corrupt the books
3. **Skills are markdown** — easy to modify, extend, version
4. **No separate backend** — Next.js API routes call directly into @clawbooks/core
5. **CLI is not replaced** — both web and CLI share @clawbooks/core
