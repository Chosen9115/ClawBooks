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
      "Categorize uncategorized imported transactions that are currently staged. Uses AI to suggest appropriate expense/income accounts.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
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
      return await handleCategorizeTransactions(workspace);
    case "get_income_statement":
      return await handleGetIncomeStatement(input, workspace);
    default:
      return `Error: Unknown tool "${name}"`;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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
      return `Transaction written but bean-check found errors:\n${formatErrors(validation.errors)}`;
    }

    return `Transaction added successfully: ${date} "${payee}" "${narration}" with ${postings.length} postings.`;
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

  try {
    const directive = formatOpenAccount(account, date, currencies);
    await appendToLedger(workspace.ledgerPath, directive);

    const validation = await validate(workspace.ledgerPath);
    if (!validation.valid) {
      return `Account directive written but bean-check found errors:\n${formatErrors(validation.errors)}`;
    }

    return `Account opened: ${account} (${date})`;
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
  workspace: WorkspaceConfig
): Promise<string> {
  const { categorize } = await import("../import/categorizer.js");
  const { query } = await import("../beancount/query.js");
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");

  try {
    // Read staged transactions from the workspace staging file
    const stagingPath = join(workspace.workspacePath, ".clawbooks", "staging.json");
    let staged: Array<{ date: string; description: string; amount: number; currency: string }>;
    try {
      const raw = await readFile(stagingPath, "utf-8");
      staged = JSON.parse(raw);
    } catch {
      return "No staged transactions found. Import a CSV first.";
    }

    if (staged.length === 0) {
      return "No uncategorized transactions in staging.";
    }

    // Get existing accounts for context
    const accountsResult = await query(
      workspace.ledgerPath,
      "SELECT DISTINCT account ORDER BY account"
    );
    const existingAccounts = accountsResult.rows.map((r) => r.account ?? r[accountsResult.columns[0]]);

    const categorized = await categorize(staged, existingAccounts);

    const summary = categorized
      .slice(0, 10)
      .map((t) => `  ${t.date} | ${t.description} | ${t.amount} ${t.currency} -> ${t.account} (${Math.round(t.confidence * 100)}%)`)
      .join("\n");

    const moreMsg = categorized.length > 10
      ? `\n  ... and ${categorized.length - 10} more`
      : "";

    return `Categorized ${categorized.length} of ${staged.length} transactions:\n${summary}${moreMsg}`;
  } catch (err) {
    return `Error categorizing transactions: ${err instanceof Error ? err.message : String(err)}`;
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
