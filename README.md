# ClawBooks

**AI-powered double-entry accounting** — beancount + Claude + Next.js.

ClawBooks is an AI agent that manages your books using [beancount](https://beancount.github.io/) as the source of truth. Chat with it in the terminal or through a web dashboard — it reads your ledger, imports bank statements, categorizes transactions, and writes valid beancount entries. Every write is validated by `bean-check` before it's accepted.

> **Status:** Work in progress. Core engine and CLI are functional. Web dashboard is under active development.

---

## How It Works

```
Browser  →  Next.js Dashboard (localhost:3100)  →  @clawbooks/core
Terminal →  Ink CLI                              →  @clawbooks/core
                                                        ↓
                                                  .beancount files (source of truth)
                                                  bean-check (validates every write)
                                                  bean-query (BQL queries)
                                                  Claude API (AI agent)
```

The core principle: **bean-check is the gatekeeper.** The agent cannot corrupt your books — every write is validated before it's committed.

## Features

- **AI Chat** — ask your accountant questions, get answers grounded in your actual ledger
- **CSV Import** — import bank/credit card statements with automatic categorization and deduplication
- **Validation** — every write runs through `bean-check`; broken entries are rejected and retried
- **BQL Queries** — run beancount queries from the CLI or web UI
- **Web Dashboard** — Next.js 15 app with charts, account views, and transaction tables
- **Invoice & Receipt Management** — track invoices and attach receipts
- **Fava Integration** — launch the Fava web UI directly from the CLI

## Prerequisites

- **Node.js 22+**
- **pnpm 9+**
- **Python 3.8+** with beancount installed (`pip install beancount fava`)
- **Anthropic API key** — set `ANTHROPIC_API_KEY` in your environment

## Quick Start

```bash
# Clone and install
git clone https://github.com/Chosen9115/ClawBooks.git
cd ClawBooks
pnpm install

# Build
pnpm build

# Run the CLI
pnpm dev:cli

# Run the web dashboard
pnpm dev:web
```

## Monorepo Structure

```
packages/
  core/           @clawbooks/core — beancount engine, AI agent, import pipeline
  cli/            @clawbooks/cli  — terminal interface (Ink + Commander)
  web/            @clawbooks/web  — Next.js 15 dashboard (localhost:3100)
  create-clawbooks/               — npx installer (planned)
```

### `@clawbooks/core`

The shared engine. Handles beancount parsing/writing/validation, the Claude agent loop, CSV import with dedup, invoice/receipt management, and query execution.

### `@clawbooks/cli`

Terminal UI built with [Ink](https://github.com/vadimdemedes/ink) (React for CLIs) and [Commander](https://github.com/tj/commander.js). Provides `clawbooks chat`, `clawbooks import`, `clawbooks check`, and more.

### `@clawbooks/web`

Next.js 15 dashboard with Tailwind CSS, Recharts, and TanStack Table. Calls directly into `@clawbooks/core` via API routes — no separate backend.

## Development

```bash
pnpm dev              # Run all packages in dev mode
pnpm dev:web          # Web dashboard only (localhost:3100)
pnpm dev:cli          # CLI only
pnpm build            # Build all packages
pnpm test             # Run all tests
pnpm check            # TypeScript type check
```

### Per-package commands

```bash
pnpm --filter @clawbooks/core test        # Core tests
pnpm --filter @clawbooks/core test:unit   # Unit tests only
pnpm --filter @clawbooks/web dev          # Web dev server
pnpm --filter @clawbooks/cli dev          # CLI dev mode
```

## Tech Stack

| Layer | Tech |
|-------|------|
| Runtime | Node.js 22, TypeScript, pnpm workspaces, Turborepo |
| AI | Claude API (`@anthropic-ai/sdk`) |
| CLI | Ink 5, Commander |
| Web | Next.js 15, Tailwind CSS, Recharts, TanStack Table, Zustand |
| Accounting | beancount, Fava, DuckDB (cache) |
| Testing | Vitest |

## License

MIT
