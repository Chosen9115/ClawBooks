# ClawBooks

AI Agent Accountant — beancount + Claude + Fava.

An agentic CLI tool that combines AI with double-entry accounting. Built on **beancount** for correctness and **Fava** for visualization.

## Prerequisites

- **Node.js** 22+
- **Python 3.8+** with beancount installed (`pip install beancount fava`)
- **Anthropic API key** (set `ANTHROPIC_API_KEY` environment variable)

## Install

```bash
npm install
```

## Usage

```bash
# Initialize a new workspace (creates ledger from template)
npx clawbooks init

# Start interactive chat with your AI accountant
npx clawbooks chat

# Import a bank CSV file
npx clawbooks import ./downloads/bank-statement.csv

# Launch Fava web UI
npx clawbooks fava

# Validate your ledger
npx clawbooks check

# Run a BQL query
npx clawbooks query "SELECT account, sum(position) WHERE account ~ 'Expenses' GROUP BY account"
```

## Development

```bash
# Run in dev mode with hot reload
npm run dev

# Type check
npm run check

# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests (requires beancount)
npm run test:integration

# Build for distribution
npm run build
```

## Architecture

```
User (CLI) → AI Agent (Claude) → reads/writes → .beancount files
                 │                                     ↓
                 │                            Fava (localhost:5000)
                 └→ bean-check validates every write
```

The core principle: **bean-check is the gatekeeper**. Every write operation is validated before being accepted. Broken books are worse than no books.

## Project Structure

```
src/
  index.ts              — CLI entry point (commander)
  cli/app.tsx            — Ink chat interface
  agent/                 — Claude API agent loop + tools
  beancount/             — Parser, writer, validator, query
  import/                — CSV importer, categorizer, dedup
  fava/                  — Fava process management
  utils/                 — Config, logger, dates

skills/                  — Markdown skill files loaded into agent context
templates/               — Starter beancount ledger templates
```

## License

MIT
