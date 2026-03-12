import { execa } from "execa";

// ── Types ──────────────────────────────────────────────────────────────────

export interface QueryResult {
  columns: string[];
  rows: Record<string, string>[];
  raw: string;
}

// ── Parsing ────────────────────────────────────────────────────────────────

/**
 * Parse bean-query text output into structured data.
 *
 * bean-query outputs a table like:
 *   account         balance
 *   --------------- --------
 *   Assets:Checking 1234.56 USD
 *
 * Or CSV-style with -f csv.
 * We use CSV mode for reliable parsing.
 */
function parseCSVOutput(raw: string): {
  columns: string[];
  rows: Record<string, string>[];
} {
  const lines = raw.split("\n").filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }

  // First line is the header
  const columns = parseCSVLine(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: Record<string, string> = {};
    for (let j = 0; j < columns.length; j++) {
      row[columns[j]] = values[j] ?? "";
    }
    rows.push(row);
  }

  return { columns, rows };
}

/**
 * Simple CSV line parser that handles quoted fields.
 */
function parseCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current.trim());
  return fields;
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Run an arbitrary BQL query against a ledger file.
 *
 * Uses bean-query with CSV output for reliable parsing.
 */
export async function query(
  ledgerPath: string,
  bql: string,
): Promise<QueryResult> {
  try {
    const result = await execa(
      "bean-query",
      ["-f", "csv", ledgerPath, bql],
      { reject: false },
    );

    const raw = result.stdout;

    if (result.exitCode !== 0) {
      const errorMsg = result.stderr || result.stdout || "bean-query failed";
      throw new Error(`bean-query error (exit ${result.exitCode}): ${errorMsg}`);
    }

    const { columns, rows } = parseCSVOutput(raw);
    return { columns, rows, raw };
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("bean-query error")) {
      throw error;
    }
    const message =
      error instanceof Error ? error.message : "Unknown error running bean-query";
    throw new Error(`bean-query failed: ${message}`);
  }
}

/**
 * Get account balances, optionally filtered to a specific account pattern.
 */
export async function getBalances(
  ledgerPath: string,
  account?: string,
): Promise<QueryResult> {
  let bql = "SELECT account, sum(position) AS balance";
  if (account) {
    bql += ` WHERE account ~ "${account}"`;
  }
  bql += " GROUP BY account ORDER BY account";
  return query(ledgerPath, bql);
}

/**
 * Get an income statement for a given year (or all time if no year specified).
 */
export async function getIncomeStatement(
  ledgerPath: string,
  year?: number,
): Promise<QueryResult> {
  let bql =
    'SELECT account, sum(position) AS total WHERE account ~ "^(Income|Expenses):"';
  if (year) {
    bql += ` AND year = ${year}`;
  }
  bql += " GROUP BY account ORDER BY account";
  return query(ledgerPath, bql);
}
