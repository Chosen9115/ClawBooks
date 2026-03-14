import type { Database } from "duckdb";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extractTransactions } from "../beancount/parser.js";
import { getAccountType } from "../beancount/accounts.js";
import { runExec } from "./db.js";

/**
 * Generate a stable ID for a transaction based on its content.
 */
function transactionId(date: string, narration: string, index: number): string {
  const hash = createHash("sha256")
    .update(`${date}|${narration}|${index}`)
    .digest("hex")
    .slice(0, 12);
  return `txn_${hash}`;
}

/**
 * Parse open directives from beancount content.
 * Returns array of { name, date, currencies }
 */
function extractOpenDirectives(content: string): Array<{
  name: string;
  date: string;
  currencies: string[];
}> {
  const results: Array<{ name: string; date: string; currencies: string[] }> =
    [];
  const lines = content.split("\n");

  for (const line of lines) {
    const match = line.match(
      /^(\d{4}-\d{2}-\d{2})\s+open\s+([A-Z][A-Za-z0-9:_-]+(?::[A-Z][A-Za-z0-9_-]*)*)(?:\s+(.+))?/,
    );
    if (match) {
      const currencies = match[3]
        ? match[3]
            .trim()
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        : [];
      results.push({ name: match[2], date: match[1], currencies });
    }
  }

  return results;
}

/**
 * Escape a string for use in a SQL single-quoted literal.
 */
function esc(s: string): string {
  return s.replace(/'/g, "''");
}

/**
 * Hydrate the DuckDB cache from beancount files.
 * Clears existing data and re-imports everything.
 */
export async function hydrate(
  db: Database,
  beancountFiles: string[],
): Promise<{
  accounts: number;
  transactions: number;
}> {
  // Clear existing data
  await runExec(
    db,
    `
    DELETE FROM postings;
    DELETE FROM transactions;
    DELETE FROM accounts;
  `,
  );

  let totalAccounts = 0;
  let totalTransactions = 0;

  for (const filePath of beancountFiles) {
    let content: string;
    try {
      content = await readFile(filePath, "utf-8");
    } catch {
      continue;
    }

    // Extract and insert accounts
    const openDirectives = extractOpenDirectives(content);
    for (const directive of openDirectives) {
      let accountType: string;
      try {
        accountType = getAccountType(directive.name);
      } catch {
        continue;
      }

      const parent =
        directive.name.split(":").slice(0, -1).join(":") || null;

      try {
        await runExec(
          db,
          `
          INSERT OR REPLACE INTO accounts (name, type, open_date, currencies, parent)
          VALUES ('${esc(directive.name)}', '${esc(accountType)}', '${directive.date}',
                  ${directive.currencies.length > 0 ? `['${directive.currencies.map(esc).join("','")}']` : "NULL"},
                  ${parent ? `'${esc(parent)}'` : "NULL"})
        `,
        );
        totalAccounts++;
      } catch {
        // Skip duplicate accounts
      }
    }

    // Extract and insert transactions
    const transactions = extractTransactions(content);
    for (let i = 0; i < transactions.length; i++) {
      const txn = transactions[i];
      const id = transactionId(txn.date, txn.narration, i);

      const payee = txn.payee ? `'${esc(txn.payee)}'` : "NULL";
      const narration = esc(txn.narration);
      const flag = txn.flag ?? "*";
      const tags =
        txn.tags && txn.tags.length > 0
          ? `['${txn.tags.map(esc).join("','")}']`
          : "NULL";
      const links =
        txn.links && txn.links.length > 0
          ? `['${txn.links.map(esc).join("','")}']`
          : "NULL";

      try {
        await runExec(
          db,
          `
          INSERT OR REPLACE INTO transactions (id, date, flag, payee, narration, tags, links, source_file)
          VALUES ('${id}', '${txn.date}', '${flag}', ${payee}, '${narration}', ${tags}, ${links}, '${esc(filePath)}')
        `,
        );
        totalTransactions++;

        // Insert postings
        for (let j = 0; j < txn.postings.length; j++) {
          const p = txn.postings[j];
          const postingId = `${id}_p${j}`;

          await runExec(
            db,
            `
            INSERT OR REPLACE INTO postings (id, transaction_id, account, amount, currency, cost_number, cost_currency, price_number, price_currency)
            VALUES ('${postingId}', '${id}', '${esc(p.account)}',
                    ${p.amount ?? "NULL"}, ${p.currency ? `'${esc(p.currency)}'` : "NULL"},
                    ${p.cost?.number ?? "NULL"}, ${p.cost?.currency ? `'${esc(p.cost.currency)}'` : "NULL"},
                    ${p.price?.number ?? "NULL"}, ${p.price?.currency ? `'${esc(p.price.currency)}'` : "NULL"})
          `,
          );
        }
      } catch {
        // Skip problematic transactions
      }
    }
  }

  return { accounts: totalAccounts, transactions: totalTransactions };
}
