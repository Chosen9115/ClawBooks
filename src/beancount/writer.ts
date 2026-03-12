import { appendFile, writeFile } from "node:fs/promises";

// ── Types ──────────────────────────────────────────────────────────────────

export interface Cost {
  number: number;
  currency: string;
  date?: string;
  label?: string;
}

export interface Price {
  number: number;
  currency: string;
}

export interface Posting {
  account: string;
  amount?: number;
  currency?: string;
  cost?: Cost;
  price?: Price;
}

export interface Transaction {
  date: string;
  flag?: string;
  payee?: string;
  narration: string;
  tags?: string[];
  links?: string[];
  metadata?: Record<string, string>;
  postings: Posting[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatAmount(amount: number, currency: string): string {
  return `${amount.toFixed(2)} ${currency}`;
}

function formatCost(cost: Cost): string {
  const parts: string[] = [cost.number.toFixed(2), cost.currency];
  if (cost.date) parts.push(cost.date);
  if (cost.label) parts.push(`"${cost.label}"`);
  return `{${parts.join(", ")}}`;
}

function formatPrice(price: Price): string {
  return `@ ${price.number.toFixed(2)} ${price.currency}`;
}

function escapeString(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// ── Formatting functions ───────────────────────────────────────────────────

/**
 * Format a transaction into valid beancount syntax.
 *
 * Example output:
 *   2024-01-15 * "Coffee Shop" "Morning latte"
 *     #coffee
 *     Expenses:Food:Coffee  4.50 USD
 *     Assets:Checking
 */
export function formatTransaction(txn: Transaction): string {
  const flag = txn.flag ?? "*";

  // Build the header line
  let header = `${txn.date} ${flag}`;
  if (txn.payee !== undefined) {
    header += ` "${escapeString(txn.payee)}" "${escapeString(txn.narration)}"`;
  } else {
    header += ` "${escapeString(txn.narration)}"`;
  }

  const lines: string[] = [header];

  // Tags and links on the header or as separate lines
  if (txn.tags && txn.tags.length > 0) {
    for (const tag of txn.tags) {
      const t = tag.startsWith("#") ? tag : `#${tag}`;
      lines[0] += ` ${t}`;
    }
  }
  if (txn.links && txn.links.length > 0) {
    for (const link of txn.links) {
      const l = link.startsWith("^") ? link : `^${link}`;
      lines[0] += ` ${l}`;
    }
  }

  // Metadata
  if (txn.metadata) {
    for (const [key, value] of Object.entries(txn.metadata)) {
      lines.push(`  ${key}: "${escapeString(value)}"`);
    }
  }

  // Postings
  for (const posting of txn.postings) {
    let line = `  ${posting.account}`;
    if (posting.amount !== undefined && posting.currency) {
      line += `  ${formatAmount(posting.amount, posting.currency)}`;
      if (posting.cost) {
        line += ` ${formatCost(posting.cost)}`;
      }
      if (posting.price) {
        line += ` ${formatPrice(posting.price)}`;
      }
    }
    lines.push(line);
  }

  return lines.join("\n");
}

/**
 * Format a balance assertion.
 *
 * Example: 2024-01-15 balance Assets:Checking  1234.56 USD
 */
export function formatBalanceAssertion(
  account: string,
  date: string,
  amount: number,
  currency: string,
): string {
  return `${date} balance ${account}  ${formatAmount(amount, currency)}`;
}

/**
 * Format an open account directive.
 *
 * Example: 2024-01-01 open Assets:Checking  USD,EUR
 */
export function formatOpenAccount(
  account: string,
  date: string,
  currencies?: string[],
): string {
  let line = `${date} open ${account}`;
  if (currencies && currencies.length > 0) {
    line += `  ${currencies.join(",")}`;
  }
  return line;
}

/**
 * Format a close account directive.
 *
 * Example: 2024-12-31 close Assets:OldChecking
 */
export function formatCloseAccount(account: string, date: string): string {
  return `${date} close ${account}`;
}

/**
 * Format a commodity declaration.
 *
 * Example: 2024-01-01 commodity USD
 */
export function formatCommodity(commodity: string, date: string): string {
  return `${date} commodity ${commodity}`;
}

/**
 * Format a pad directive.
 *
 * Example: 2024-01-01 pad Assets:Checking Equity:Opening-Balances
 */
export function formatPadDirective(
  account: string,
  padAccount: string,
  date: string,
): string {
  return `${date} pad ${account} ${padAccount}`;
}

/**
 * Format a note directive.
 *
 * Example: 2024-01-15 note Assets:Checking "Opened new account"
 */
export function formatNote(
  account: string,
  date: string,
  note: string,
): string {
  return `${date} note ${account} "${escapeString(note)}"`;
}

// ── File I/O ───────────────────────────────────────────────────────────────

/**
 * Append content to a ledger file with a blank line separator.
 */
export async function appendToLedger(
  filePath: string,
  content: string,
): Promise<void> {
  await appendFile(filePath, `\n${content}\n`, "utf-8");
}

/**
 * Overwrite a ledger file with the given content.
 */
export async function writeToLedger(
  filePath: string,
  content: string,
): Promise<void> {
  await writeFile(filePath, content, "utf-8");
}
