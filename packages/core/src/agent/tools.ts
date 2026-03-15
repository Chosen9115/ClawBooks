import type Anthropic from "@anthropic-ai/sdk";

type Tool = Anthropic.Tool;

export type WorkspaceConfig = {
  ledgerPath: string;
  workspacePath: string;
  importPath: string;
};

/**
 * Claude tool definitions in Anthropic tool-use format.
 * These bridge Claude's reasoning to beancount operations.
 */
export const TOOLS: Tool[] = [
  {
    name: "add_transaction",
    description:
      "Add a new transaction to the beancount ledger. The transaction will be appended to the main ledger file and validated with bean-check.",
    input_schema: {
      type: "object" as const,
      properties: {
        date: {
          type: "string",
          description: "Transaction date in YYYY-MM-DD format",
        },
        payee: {
          type: "string",
          description: "The payee (who was paid or who paid you)",
        },
        narration: {
          type: "string",
          description: "Description of the transaction",
        },
        postings: {
          type: "array",
          description: "Array of account postings (debits and credits)",
          items: {
            type: "object",
            properties: {
              account: {
                type: "string",
                description:
                  "Full beancount account name (e.g. Expenses:Food:Restaurants)",
              },
              amount: {
                type: "number",
                description:
                  "Amount (positive for debits, negative for credits). One posting may omit amount to auto-balance.",
              },
              currency: {
                type: "string",
                description: "Currency code (e.g. USD, EUR)",
              },
            },
            required: ["account"],
          },
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Optional tags for the transaction (without # prefix)",
        },
        links: {
          type: "array",
          items: { type: "string" },
          description: "Optional links for the transaction (without ^ prefix)",
        },
      },
      required: ["date", "payee", "narration", "postings"],
    },
  },
  {
    name: "check_balance",
    description:
      "Query the current balance of one or all accounts using bean-query.",
    input_schema: {
      type: "object" as const,
      properties: {
        account: {
          type: "string",
          description:
            "Account name or prefix to check balance for. Omit to get all account balances.",
        },
      },
      required: [],
    },
  },
  {
    name: "query_ledger",
    description:
      "Run an arbitrary BQL (Beancount Query Language) query against the ledger. Use this for custom reports and analysis.",
    input_schema: {
      type: "object" as const,
      properties: {
        bql: {
          type: "string",
          description:
            'The BQL query string. Example: "SELECT account, sum(position) WHERE account ~ \'Expenses\' GROUP BY account"',
        },
      },
      required: ["bql"],
    },
  },
  {
    name: "import_csv",
    description:
      "Import transactions from a bank CSV file. Transactions will be parsed and returned for review before being added to the ledger.",
    input_schema: {
      type: "object" as const,
      properties: {
        filePath: {
          type: "string",
          description: "Path to the CSV file to import (relative to import directory or absolute)",
        },
        bankProfile: {
          type: "string",
          description:
            "Bank profile name to use for parsing (e.g. 'chase', 'bofa'). If omitted, auto-detection is attempted.",
        },
      },
      required: ["filePath"],
    },
  },
  {
    name: "open_account",
    description:
      "Open a new beancount account. The account must follow beancount naming conventions (Assets:, Liabilities:, Equity:, Income:, Expenses:).",
    input_schema: {
      type: "object" as const,
      properties: {
        account: {
          type: "string",
          description:
            "Full account name (e.g. Assets:Bank:Checking, Expenses:Food:Groceries)",
        },
        date: {
          type: "string",
          description:
            "Account opening date in YYYY-MM-DD format. Defaults to today if omitted.",
        },
        currencies: {
          type: "array",
          items: { type: "string" },
          description:
            "Allowed currencies for this account (e.g. ['USD']). Optional.",
        },
      },
      required: ["account"],
    },
  },
  {
    name: "list_accounts",
    description:
      "List all accounts in the ledger, optionally filtered by a prefix.",
    input_schema: {
      type: "object" as const,
      properties: {
        filter: {
          type: "string",
          description:
            "Account name prefix filter (e.g. 'Expenses:' to list only expense accounts)",
        },
      },
      required: [],
    },
  },
  {
    name: "validate_ledger",
    description:
      "Run bean-check on the ledger to validate all entries. Returns any errors found.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "add_balance_assertion",
    description:
      "Add a balance assertion directive to verify an account has the expected balance on a given date.",
    input_schema: {
      type: "object" as const,
      properties: {
        account: {
          type: "string",
          description: "Full account name to assert balance for",
        },
        date: {
          type: "string",
          description: "Date of the balance assertion in YYYY-MM-DD format",
        },
        amount: {
          type: "number",
          description: "Expected balance amount",
        },
        currency: {
          type: "string",
          description: "Currency code (e.g. USD)",
        },
      },
      required: ["account", "date", "amount", "currency"],
    },
  },
  {
    name: "categorize_transactions",
    description:
      "Find and recategorize transactions in the ledger that are currently assigned to Uncategorized accounts (Expenses:Uncategorized or Income:Uncategorized). Returns suggested account assignments based on the transaction descriptions and existing accounts.",
    input_schema: {
      type: "object" as const,
      properties: {
        limit: {
          type: "number",
          description: "Maximum number of uncategorized transactions to process. Defaults to 50.",
        },
      },
      required: [],
    },
  },
  {
    name: "recategorize_transaction",
    description:
      "Change the account of an existing transaction in the ledger. Use this to recategorize imported transactions from Uncategorized accounts to proper accounts. Edits the transaction in-place rather than creating a new one.",
    input_schema: {
      type: "object" as const,
      properties: {
        payee: {
          type: "string",
          description: "Payee name to match (exact match)",
        },
        date: {
          type: "string",
          description: "Transaction date to match (YYYY-MM-DD)",
        },
        oldAccount: {
          type: "string",
          description: "Current account to replace (e.g. Expenses:Uncategorized)",
        },
        newAccount: {
          type: "string",
          description: "New account to assign (e.g. Expenses:Legal:Services)",
        },
      },
      required: ["payee", "date", "oldAccount", "newAccount"],
    },
  },
  {
    name: "batch_recategorize",
    description:
      "Recategorize multiple transactions at once. More efficient than calling recategorize_transaction multiple times. Opens new accounts automatically if needed.",
    input_schema: {
      type: "object" as const,
      properties: {
        changes: {
          type: "array",
          description: "Array of recategorization changes",
          items: {
            type: "object",
            properties: {
              payee: { type: "string", description: "Exact payee name (case-insensitive)" },
              date: { type: "string", description: "Transaction date YYYY-MM-DD" },
              oldAccount: { type: "string", description: "Current account" },
              newAccount: { type: "string", description: "New account (CamelCase, no spaces)" },
            },
            required: ["payee", "date", "oldAccount", "newAccount"],
          },
        },
      },
      required: ["changes"],
    },
  },
  {
    name: "get_income_statement",
    description:
      "Get an income and expense summary (profit & loss) for a given period.",
    input_schema: {
      type: "object" as const,
      properties: {
        year: {
          type: "number",
          description: "Year for the report. Defaults to current year.",
        },
        month: {
          type: "number",
          description:
            "Month (1-12) for the report. Omit for full year summary.",
        },
      },
      required: [],
    },
  },
];

/**
 * Execute a tool by name, dispatching to the appropriate beancount/import module.
 * Returns a string result suitable for sending back to Claude as a tool_result.
 */
export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  switch (name) {
    case "add_transaction":
      return await handleAddTransaction(input, workspace);
    case "check_balance":
      return await handleCheckBalance(input, workspace);
    case "query_ledger":
      return await handleQueryLedger(input, workspace);
    case "import_csv":
      return await handleImportCsv(input, workspace);
    case "open_account":
      return await handleOpenAccount(input, workspace);
    case "list_accounts":
      return await handleListAccounts(input, workspace);
    case "validate_ledger":
      return await handleValidateLedger(workspace);
    case "add_balance_assertion":
      return await handleAddBalanceAssertion(input, workspace);
    case "categorize_transactions":
      return await handleCategorizeTransactions(input, workspace);
    case "recategorize_transaction":
      return await handleRecategorizeTransaction(input, workspace);
    case "batch_recategorize":
      return await handleBatchRecategorize(input, workspace);
    case "get_income_statement":
      return await handleGetIncomeStatement(input, workspace);
    default:
      return `Error: Unknown tool "${name}"`;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Snapshot the ledger before a write, validate after, auto-revert on failure.
 * Returns null if validation passed, or an error message if reverted.
 */
async function validateOrRevert(ledgerPath: string): Promise<string | null> {
  const { validate } = await import("../beancount/validator.js");
  const validation = await validate(ledgerPath);
  if (validation.valid) return null;
  return formatErrors(validation.errors).slice(0, 300);
}

/** Format a QueryResult as a human-readable string for Claude. */
function formatQueryResult(result: { columns: string[]; rows: Record<string, string>[]; raw: string }): string {
  if (result.rows.length === 0) {
    return "No results.";
  }
  return result.raw;
}

/** Format BeanError[] into a readable string. */
function formatErrors(errors: { file: string; line: number; message: string }[]): string {
  return errors.map((e) => `${e.file}:${e.line}: ${e.message}`).join("\n");
}

// ---------------------------------------------------------------------------
// Tool handlers — each calls into the beancount/import modules
// ---------------------------------------------------------------------------

async function handleAddTransaction(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { formatTransaction, appendToLedger } = await import("../beancount/writer.js");
  const { validate } = await import("../beancount/validator.js");
  const { readFile, writeFile } = await import("node:fs/promises");

  const date = input.date as string;
  const payee = input.payee as string;
  const narration = input.narration as string;
  const postings = input.postings as Array<{
    account: string;
    amount?: number;
    currency?: string;
  }>;
  const tags = (input.tags as string[] | undefined) ?? [];
  const links = (input.links as string[] | undefined) ?? [];

  try {
    // Snapshot before write
    const snapshot = await readFile(workspace.ledgerPath, "utf-8");

    const entry = formatTransaction({
      date,
      payee,
      narration,
      postings,
      tags,
      links,
    });
    await appendToLedger(workspace.ledgerPath, entry);

    const validation = await validate(workspace.ledgerPath);
    if (!validation.valid) {
      // Auto-revert
      await writeFile(workspace.ledgerPath, snapshot, "utf-8");
      return `REVERTED: bean-check failed. ${formatErrors(validation.errors).slice(0, 300)}`;
    }

    return `Transaction added: ${date} "${payee}" "${narration}" (${postings.length} postings). bean-check passed.`;
  } catch (err) {
    return `Error adding transaction: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleCheckBalance(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { getBalances } = await import("../beancount/query.js");

  const account = input.account as string | undefined;

  try {
    const result = await getBalances(workspace.ledgerPath, account);
    return formatQueryResult(result);
  } catch (err) {
    return `Error checking balance: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleQueryLedger(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { query } = await import("../beancount/query.js");

  const bql = input.bql as string;

  try {
    const result = await query(workspace.ledgerPath, bql);
    return formatQueryResult(result);
  } catch (err) {
    return `Error running query: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleImportCsv(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { parseCSV, detectBankFormat } = await import("../import/csv.js");

  const filePath = input.filePath as string;
  const bankProfileName = input.bankProfile as string | undefined;

  // Resolve relative paths against the import directory
  const resolvedPath = filePath.startsWith("/")
    ? filePath
    : `${workspace.importPath}/${filePath}`;

  try {
    // Auto-detect bank format if not specified
    let profile = bankProfileName ? undefined : await detectBankFormat(resolvedPath);

    const transactions = await parseCSV(resolvedPath, profile ?? undefined);

    if (transactions.length === 0) {
      return `No transactions found in ${filePath}.`;
    }

    // Return a summary for the agent to review
    const summary = transactions
      .slice(0, 10)
      .map((t) => `  ${t.date} | ${t.description} | ${t.amount} ${t.currency}`)
      .join("\n");

    const moreMsg = transactions.length > 10
      ? `\n  ... and ${transactions.length - 10} more`
      : "";

    return `Parsed ${transactions.length} transactions from ${filePath}:\n${summary}${moreMsg}\n\nTransactions are ready for categorization and import to the ledger.`;
  } catch (err) {
    return `Error importing CSV: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleOpenAccount(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { formatOpenAccount, appendToLedger } = await import("../beancount/writer.js");
  const { validate } = await import("../beancount/validator.js");

  const account = input.account as string;
  const date = (input.date as string) ?? new Date().toISOString().slice(0, 10);
  const currencies = input.currencies as string[] | undefined;

  // Validate account name syntax before writing
  const VALID_ACCOUNT_RE = /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+$/;
  if (!VALID_ACCOUNT_RE.test(account)) {
    return `Invalid account name "${account}". Beancount accounts must: start with Assets/Liabilities/Equity/Income/Expenses, use colons as separators, each component starts uppercase, NO SPACES. Example: Income:PartnershipServices`;
  }

  try {
    const { readFile, writeFile } = await import("node:fs/promises");
    const snapshot = await readFile(workspace.ledgerPath, "utf-8");

    // If no date provided, use the earliest open date in the ledger
    // so the new account is active for all existing transactions.
    let openDate = date;
    if (!(input.date as string)) {
      const earlyMatch = snapshot.match(/^(\d{4}-\d{2}-\d{2})\s+open\s/m);
      if (earlyMatch) {
        openDate = earlyMatch[1];
      }
    }

    // Check if account already exists — if so, check if date needs fixing
    const existingMatch = snapshot.match(new RegExp(`^(\\d{4}-\\d{2}-\\d{2})\\s+open\\s+${account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "m"));
    if (existingMatch) {
      const existingDate = existingMatch[1];
      if (existingDate > openDate) {
        // Account exists but opened too late — fix the date
        const fixed = snapshot.replace(existingMatch[0], `${openDate} open ${account}`);
        await writeFile(workspace.ledgerPath, fixed, "utf-8");
        const validation = await validate(workspace.ledgerPath);
        if (!validation.valid) {
          await writeFile(workspace.ledgerPath, snapshot, "utf-8");
          return `REVERTED: couldn't fix open date for ${account}. ${formatErrors(validation.errors).slice(0, 300)}`;
        }
        return `Account ${account} open date updated: ${existingDate} → ${openDate}. bean-check passed.`;
      }
      return `Account ${account} is already open (${existingDate}).`;
    }

    // Insert open directive BEFORE the first transaction (not at the end).
    const directive = formatOpenAccount(account, openDate, currencies);
    const lines = snapshot.split("\n");
    let insertIdx = lines.length;
    for (let i = 0; i < lines.length; i++) {
      if (/^\d{4}-\d{2}-\d{2}\s+\*/.test(lines[i])) {
        insertIdx = i;
        break;
      }
    }
    lines.splice(insertIdx, 0, directive, "");
    await writeFile(workspace.ledgerPath, lines.join("\n"), "utf-8");

    const validation = await validate(workspace.ledgerPath);
    if (!validation.valid) {
      await writeFile(workspace.ledgerPath, snapshot, "utf-8");
      return `REVERTED: bean-check failed after opening ${account}. ${formatErrors(validation.errors).slice(0, 300)}`;
    }

    return `Account opened: ${account} (${openDate}). bean-check passed.`;
  } catch (err) {
    return `Error opening account: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleListAccounts(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { query } = await import("../beancount/query.js");

  const filter = input.filter as string | undefined;
  const bql = filter
    ? `SELECT DISTINCT account WHERE account ~ '${filter}' ORDER BY account`
    : `SELECT DISTINCT account ORDER BY account`;

  try {
    const result = await query(workspace.ledgerPath, bql);
    return formatQueryResult(result);
  } catch (err) {
    return `Error listing accounts: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleValidateLedger(
  workspace: WorkspaceConfig
): Promise<string> {
  const { validate } = await import("../beancount/validator.js");

  try {
    const result = await validate(workspace.ledgerPath);
    if (result.valid) {
      return "Ledger is valid. bean-check passed with no errors.";
    }
    return `bean-check found ${result.errors.length} error(s):\n${formatErrors(result.errors)}`;
  } catch (err) {
    return `Error validating ledger: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleAddBalanceAssertion(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { formatBalanceAssertion, appendToLedger } = await import("../beancount/writer.js");
  const { validate } = await import("../beancount/validator.js");

  const account = input.account as string;
  const date = input.date as string;
  const amount = input.amount as number;
  const currency = input.currency as string;

  try {
    const directive = formatBalanceAssertion(account, date, amount, currency);
    await appendToLedger(workspace.ledgerPath, directive);

    const validation = await validate(workspace.ledgerPath);
    if (!validation.valid) {
      return `Balance assertion written but bean-check found errors (balance mismatch?):\n${formatErrors(validation.errors)}`;
    }

    return `Balance assertion added: ${account} should have ${amount} ${currency} on ${date}.`;
  } catch (err) {
    return `Error adding balance assertion: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleCategorizeTransactions(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { extractTransactions } = await import("../beancount/parser.js");
  const { readFile } = await import("node:fs/promises");

  try {
    const limit = (input.limit as number) ?? 50;

    // Read ledger and find uncategorized transactions
    const ledgerContent = await readFile(workspace.ledgerPath, "utf-8");
    const allTxns = extractTransactions(ledgerContent);

    const uncategorized = allTxns.filter((txn) =>
      txn.postings.some(
        (p) => p.account === "Expenses:Uncategorized" || p.account === "Income:Uncategorized",
      ),
    );

    if (uncategorized.length === 0) {
      return "No uncategorized transactions found in the ledger. All transactions are already categorized.";
    }

    // Get existing accounts from all transactions (no bean-query dependency)
    const accountSet = new Set<string>();
    for (const txn of allTxns) {
      for (const p of txn.postings) {
        if (p.account !== "Expenses:Uncategorized" && p.account !== "Income:Uncategorized") {
          accountSet.add(p.account);
        }
      }
    }
    // Also extract from open directives in the file
    for (const match of ledgerContent.matchAll(/^\d{4}-\d{2}-\d{2}\s+open\s+(\S+)/gm)) {
      if (match[1] !== "Expenses:Uncategorized" && match[1] !== "Income:Uncategorized") {
        accountSet.add(match[1]);
      }
    }
    const existingAccounts = [...accountSet].sort();

    const batch = uncategorized.slice(0, limit);

    // Format with EXACT payee names so the agent uses them verbatim
    const summary = batch.map((txn) => {
      const uncatPosting = txn.postings.find(
        (p) => p.account === "Expenses:Uncategorized" || p.account === "Income:Uncategorized",
      );
      const amount = uncatPosting?.amount ?? 0;
      const currency = uncatPosting?.currency ?? "USD";
      const currentAccount = uncatPosting?.account ?? "unknown";
      return `  date=${txn.date} payee="${txn.payee ?? ""}" | ${amount} ${currency} | oldAccount=${currentAccount}`;
    }).join("\n");

    const moreMsg = uncategorized.length > limit
      ? `\n\n... and ${uncategorized.length - limit} more.`
      : "";

    return `Found ${uncategorized.length} uncategorized (showing ${batch.length}):\n\n${summary}${moreMsg}\n\nAccounts: ${existingAccounts.join(", ")}\n\nIMPORTANT: Use recategorize_transaction with the EXACT payee and date from above. Do NOT create new transactions. Open the new account first if it doesn't exist.`;
  } catch (err) {
    return `Error finding uncategorized transactions: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleRecategorizeTransaction(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig,
): Promise<string> {
  const { readFile, writeFile } = await import("node:fs/promises");
  const { validate } = await import("../beancount/validator.js");

  const payee = input.payee as string;
  const date = input.date as string;
  const oldAccount = input.oldAccount as string;
  const newAccount = input.newAccount as string;

  // Validate new account name
  const VALID_ACCOUNT_RE = /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+$/;
  if (!VALID_ACCOUNT_RE.test(newAccount)) {
    return `Invalid account name "${newAccount}". Beancount accounts: no spaces, CamelCase, colons as separators. Example: Income:PartnershipServices`;
  }

  try {
    const content = await readFile(workspace.ledgerPath, "utf-8");
    const lines = content.split("\n");

    let found = false;
    let inTargetTxn = false;
    const recategorizedAt = new Date().toISOString();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Match transaction header: YYYY-MM-DD * "payee" "narration" (case-insensitive payee)
      if (line.startsWith(date) && line.toLowerCase().includes(`"${payee.toLowerCase()}"`)) {
        inTargetTxn = true;
        continue;
      }

      // Inside the target transaction, look for the old account posting
      if (inTargetTxn) {
        if (line.trim() === "" || (!line.startsWith(" ") && !line.startsWith("\t"))) {
          // End of transaction block
          inTargetTxn = false;
          continue;
        }

        if (line.includes(oldAccount)) {
          // Replace the account
          lines[i] = line.replace(oldAccount, newAccount);
          // Insert audit metadata after the posting line
          const auditLines = [
            `    recategorized-at: "${recategorizedAt}"`,
            `    recategorized-by: "ai-agent"`,
            `    previous-account: "${oldAccount}"`,
          ];
          lines.splice(i + 1, 0, ...auditLines);
          found = true;
          inTargetTxn = false; // done with this transaction
        }
      }
    }

    if (!found) {
      return `No transaction found matching date=${date}, payee="${payee}" with account ${oldAccount}.`;
    }

    // Write back and validate — auto-revert if bean-check fails
    const originalContent = content;
    await writeFile(workspace.ledgerPath, lines.join("\n"), "utf-8");

    const validation = await validate(workspace.ledgerPath);
    if (!validation.valid) {
      // Revert the change — don't leave the ledger broken
      await writeFile(workspace.ledgerPath, originalContent, "utf-8");
      return `REVERTED: bean-check failed after recategorizing ${oldAccount} → ${newAccount}. The ledger was restored. Errors: ${formatErrors(validation.errors).slice(0, 300)}. Make sure the target account exists (open it first) and the name is valid.`;
    }

    return `Recategorized: ${date} "${payee}" — changed ${oldAccount} → ${newAccount}. bean-check passed.`;
  } catch (err) {
    return `Error recategorizing: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleBatchRecategorize(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig,
): Promise<string> {
  const { readFile, writeFile } = await import("node:fs/promises");
  const { validate } = await import("../beancount/validator.js");
  const { formatOpenAccount } = await import("../beancount/writer.js");

  const changes = input.changes as Array<{
    payee: string;
    date: string;
    oldAccount: string;
    newAccount: string;
  }>;

  if (!changes?.length) {
    return "No changes provided.";
  }

  const VALID_ACCOUNT_RE = /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+$/;

  // Validate all new account names first
  for (const c of changes) {
    if (!VALID_ACCOUNT_RE.test(c.newAccount)) {
      return `Invalid account name "${c.newAccount}". No spaces, CamelCase, colons as separators.`;
    }
  }

  try {
    const snapshot = await readFile(workspace.ledgerPath, "utf-8");
    let content = snapshot;

    // Collect unique new accounts that need to be opened
    const newAccounts = [...new Set(changes.map((c) => c.newAccount))];
    const earlyMatch = content.match(/^(\d{4}-\d{2}-\d{2})\s+open\s/m);
    const openDate = earlyMatch?.[1] ?? "2020-01-01";

    for (const acct of newAccounts) {
      if (!content.includes(`open ${acct}`)) {
        // Insert before first transaction
        const lines = content.split("\n");
        let insertIdx = lines.length;
        for (let i = 0; i < lines.length; i++) {
          if (/^\d{4}-\d{2}-\d{2}\s+\*/.test(lines[i])) {
            insertIdx = i;
            break;
          }
        }
        lines.splice(insertIdx, 0, formatOpenAccount(acct, openDate), "");
        content = lines.join("\n");
      }
    }

    // Apply all recategorizations
    const results: string[] = [];
    const lines = content.split("\n");
    const recategorizedAt = new Date().toISOString();

    for (const change of changes) {
      let found = false;
      let inTargetTxn = false;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (line.startsWith(change.date) && line.toLowerCase().includes(`"${change.payee.toLowerCase()}"`)) {
          inTargetTxn = true;
          continue;
        }

        if (inTargetTxn) {
          if (line.trim() === "" || (!line.startsWith(" ") && !line.startsWith("\t"))) {
            inTargetTxn = false;
            continue;
          }

          if (line.includes(change.oldAccount)) {
            lines[i] = line.replace(change.oldAccount, change.newAccount);
            lines.splice(i + 1, 0,
              `    recategorized-at: "${recategorizedAt}"`,
              `    recategorized-by: "ai-agent"`,
              `    previous-account: "${change.oldAccount}"`,
            );
            found = true;
            inTargetTxn = false;
            break;
          }
        }
      }

      if (found) {
        results.push(`${change.date} "${change.payee}": ${change.oldAccount} → ${change.newAccount}`);
      } else {
        results.push(`${change.date} "${change.payee}": NOT FOUND`);
      }
    }

    // Write and validate
    await writeFile(workspace.ledgerPath, lines.join("\n"), "utf-8");
    const validation = await validate(workspace.ledgerPath);

    if (!validation.valid) {
      await writeFile(workspace.ledgerPath, snapshot, "utf-8");
      return `REVERTED: bean-check failed. ${formatErrors(validation.errors).slice(0, 300)}`;
    }

    const succeeded = results.filter((r) => !r.includes("NOT FOUND")).length;
    const failed = results.filter((r) => r.includes("NOT FOUND")).length;

    return `Batch recategorized ${succeeded}/${changes.length} transactions. bean-check passed.\n${results.join("\n")}${failed > 0 ? `\n\n${failed} not found — check payee/date.` : ""}`;
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

async function handleGetIncomeStatement(
  input: Record<string, unknown>,
  workspace: WorkspaceConfig
): Promise<string> {
  const { getIncomeStatement } = await import("../beancount/query.js");

  const year = input.year as number | undefined;
  const month = input.month as number | undefined;

  try {
    // Use the dedicated helper when no month filter is needed
    if (!month) {
      const result = await getIncomeStatement(workspace.ledgerPath, year);
      const period = year ? `${year}` : "all time";
      return `Income Statement for ${period}:\n\n${formatQueryResult(result)}`;
    }

    // For month-specific queries, build a custom BQL
    const { query } = await import("../beancount/query.js");
    const y = year ?? new Date().getFullYear();
    const monthStr = String(month).padStart(2, "0");
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? y + 1 : y;
    const nextMonthStr = String(nextMonth).padStart(2, "0");
    const dateFilter = `date >= ${y}-${monthStr}-01 AND date < ${nextYear}-${nextMonthStr}-01`;

    const bql = `SELECT account, sum(position) AS total WHERE account ~ "^(Income|Expenses):" AND ${dateFilter} GROUP BY account ORDER BY account`;

    const result = await query(workspace.ledgerPath, bql);
    return `Income Statement for ${y}-${monthStr}:\n\n${formatQueryResult(result)}`;
  } catch (err) {
    return `Error generating income statement: ${err instanceof Error ? err.message : String(err)}`;
  }
}
