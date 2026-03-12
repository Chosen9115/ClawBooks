# ClawBooks — AI Agent Accountant

An agentic CLI tool that combines AI with double-entry accounting.
Built on **beancount** for correctness and **Fava** for visualization.
Inspired by DenchClaw's skills-based agent architecture.

## Architecture

```
User (CLI) → AI Agent (Claude) → reads/writes → .beancount files (the ledger)
                 |                                       ↓
                 |                              Fava (localhost:5000)
                 |                              renders everything
                 └→ bean-check validates every write
                 └→ bean-query answers analytical questions
                 └→ CSV/OFX importers parse bank exports
```

### Core Principle: bean-check is the gatekeeper
Every time the agent writes to a .beancount file, it MUST run `bean-check`
before considering the operation successful. If bean-check fails, the agent
must fix the entry and retry. This is non-negotiable — broken books are worse
than no books.

## Tech Stack

- **Runtime**: Node.js 22+ / TypeScript with tsx
- **AI**: @anthropic-ai/sdk (Claude API)
- **CLI UI**: ink (React for terminals) + commander
- **Accounting**: beancount + fava (Python, installed via pip)
- **Testing**: vitest
- **Validation**: bean-check (runs after every write)
- **Querying**: bean-query (for analytical questions)

## Project Structure

```
src/
  index.ts              — CLI entry point (commander + ink)
  cli/
    app.tsx             — Main ink application (chat interface)
    components/         — Reusable ink components
  agent/
    agent.ts            — Core agent loop (Claude API + tool use)
    skills.ts           — Skill loader (reads SKILL.md files)
    tools.ts            — Tool definitions for Claude (beancount ops)
    context.ts          — Conversation context & memory
  beancount/
    parser.ts           — Parse .beancount files into structured data
    writer.ts           — Write transactions/directives to .beancount
    validator.ts        — Run bean-check, parse errors
    query.ts            — Run bean-query, parse results
    formatter.ts        — Run bean-format for consistent styling
    accounts.ts         — Account hierarchy helpers
  import/
    csv.ts              — CSV bank statement importer
    ofx.ts              — OFX/QFX importer
    categorizer.ts      — AI-powered transaction categorization
    dedup.ts            — Duplicate transaction detection
  fava/
    server.ts           — Start/stop/manage Fava process
  utils/
    config.ts           — Workspace config (~/.clawbooks/config.yaml)
    logger.ts           — Structured logging
    dates.ts            — Date parsing helpers

skills/
  accounting/SKILL.md   — Core: journal entries, account management
  import/SKILL.md       — Bank CSV/OFX import & categorization
  reconciliation/SKILL.md — Balance reconciliation
  reporting/SKILL.md    — P&L, balance sheet, cash flow queries
  tax/SKILL.md          — Tax categorization & estimates

templates/
  personal.beancount    — Starter personal finance ledger
  business.beancount    — Starter small business ledger
  accounts/
    personal-coa.beancount  — Personal chart of accounts
    business-coa.beancount  — Business chart of accounts

tests/
  unit/beancount/       — Parser, writer, validator unit tests
  unit/import/          — CSV parser, categorizer unit tests
  integration/          — Full pipeline tests (import → write → validate)
  e2e/                  — End-to-end agent conversation tests
  fixtures/             — Sample .beancount, .csv, expected outputs
```

## Testing Strategy

### Layer 1: Beancount Validation (always-on safety net)
- Every write operation calls `bean-check` on the full ledger
- If bean-check fails → revert the write, report the error
- This runs in production too, not just tests

### Layer 2: Unit Tests (vitest)
- `beancount/parser.ts` — parse sample files, verify AST
- `beancount/writer.ts` — generate entries, verify syntax
- `beancount/validator.ts` — mock bean-check responses, verify error parsing
- `import/csv.ts` — parse various bank CSV formats
- `import/categorizer.ts` — verify categorization logic

### Layer 3: Integration Tests
- Round-trip: write entry → bean-check → read back → verify
- Import pipeline: CSV → categorize → write → validate
- Query: write entries → bean-query → verify results

### Layer 4: E2E / Agent Tests
- Simulated conversations with expected tool calls
- "Add a transaction for $50 at Starbucks" → verify correct beancount output
- "Import this CSV" → verify all transactions written & validated

### Layer 5: Runtime Safety
- Pre-write snapshot (copy file before modifying)
- Post-write bean-check (reject & rollback on failure)
- Transaction dedup (never import the same transaction twice)

## Build Order (for swarm agents)

### Phase 1: Foundation (parallel)
- [ ] package.json, tsconfig, vitest config
- [ ] beancount/writer.ts + tests
- [ ] beancount/parser.ts + tests
- [ ] beancount/validator.ts + tests (needs bean-check installed)
- [ ] templates (starter beancount files)

### Phase 2: Agent Core (sequential, depends on Phase 1)
- [ ] agent/tools.ts (define tools: write_transaction, check_balance, query, import_csv, etc.)
- [ ] agent/skills.ts (load SKILL.md files)
- [ ] agent/agent.ts (Claude API tool-use loop)
- [ ] agent/context.ts (conversation memory)

### Phase 3: Import Pipeline (parallel with Phase 2)
- [ ] import/csv.ts + tests
- [ ] import/categorizer.ts + tests
- [ ] import/dedup.ts + tests

### Phase 4: CLI & UI (depends on Phase 2)
- [ ] cli/app.tsx (ink chat interface)
- [ ] src/index.ts (commander entry point)
- [ ] fava/server.ts (fava process management)

### Phase 5: Integration & Polish
- [ ] Integration tests
- [ ] E2E agent tests
- [ ] Error handling & recovery
- [ ] README.md

## Commands

```bash
# Development
pnpm dev              # Run in dev mode with tsx watch
pnpm test             # Run all tests
pnpm test:unit        # Unit tests only
pnpm test:integration # Integration tests (needs beancount installed)
pnpm build            # Build for distribution

# Usage
clawbooks             # Start interactive chat
clawbooks init        # Initialize a new workspace
clawbooks import      # Import bank CSV/OFX
clawbooks fava        # Launch Fava web UI
clawbooks check       # Run bean-check on workspace
clawbooks query       # Run bean-query
```

## Key Design Decisions

1. **Plain beancount files as source of truth** — no database, no intermediary.
   The .beancount files ARE the data. This means git versioning is free.

2. **bean-check as gatekeeper** — the agent cannot corrupt the books.
   Every write is validated before being accepted.

3. **Skills are just markdown** — easy to modify, extend, and version.
   Non-programmers can tweak the accounting behavior.

4. **Fava for UI, not custom** — don't reinvent what Fava does well.
   Focus the effort on the AI agent, not the dashboard.

5. **CLI-first** — accountants and founders want speed.
   The chat interface should feel like talking to a smart bookkeeper.
