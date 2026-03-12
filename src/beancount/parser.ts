import { readFile } from "node:fs/promises";
import type { Transaction, Posting, Cost, Price } from "./writer.js";

// ── Types ──────────────────────────────────────────────────────────────────

export interface Ledger {
  accounts: string[];
  transactions: Transaction[];
  errors: string[];
}

// ── Regex patterns ─────────────────────────────────────────────────────────

// Matches account names like Assets:Bank:Checking
const ACCOUNT_RE =
  /\b(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+\b/g;

// Matches a transaction header:
//   2024-01-15 * "Payee" "Narration" #tag ^link
//   2024-01-15 txn "Narration"
//   2024-01-15 ! "Narration"
const TXN_HEADER_RE =
  /^(\d{4}-\d{2}-\d{2})\s+([*!]|txn)\s+(.*)/;

// Matches a posting line:
//   Assets:Checking  -100.00 USD
//   Expenses:Food
//   Assets:Broker  10 AAPL {50.00 USD}
//   Assets:Broker  10 AAPL @ 55.00 USD
const POSTING_RE =
  /^\s{2,}([A-Z][A-Za-z0-9:_-]+(?::[A-Z][A-Za-z0-9_-]*)*)(?:\s+([-+]?[\d,]+(?:\.\d+)?)\s+([A-Z][A-Z0-9._-]*))?(?:\s+\{([\d.]+)\s+([A-Z][A-Z0-9._-]*)\})?(?:\s+@\s+([\d.]+)\s+([A-Z][A-Z0-9._-]*))?/;

// ── Parsing helpers ────────────────────────────────────────────────────────

/**
 * Parse quoted strings from a transaction header.
 * Handles: "Payee" "Narration" or just "Narration"
 */
function parseQuotedStrings(text: string): {
  payee?: string;
  narration: string;
  remainder: string;
} {
  const strings: string[] = [];
  let rest = text;

  while (rest.length > 0) {
    const quoteStart = rest.indexOf('"');
    if (quoteStart === -1) break;

    let end = quoteStart + 1;
    while (end < rest.length) {
      if (rest[end] === "\\") {
        end += 2; // skip escaped char
        continue;
      }
      if (rest[end] === '"') break;
      end++;
    }

    strings.push(rest.slice(quoteStart + 1, end).replace(/\\"/g, '"'));
    rest = rest.slice(end + 1);
  }

  if (strings.length >= 2) {
    return { payee: strings[0], narration: strings[1], remainder: rest };
  } else if (strings.length === 1) {
    return { narration: strings[0], remainder: rest };
  }
  return { narration: text.trim(), remainder: "" };
}

/**
 * Parse tags (#tag) and links (^link) from remainder text.
 */
function parseTagsAndLinks(text: string): {
  tags: string[];
  links: string[];
} {
  const tags: string[] = [];
  const links: string[] = [];

  for (const m of Array.from(text.matchAll(/#([A-Za-z0-9_-]+)/g))) {
    tags.push(m[1]);
  }
  for (const m of Array.from(text.matchAll(/\^([A-Za-z0-9_-]+)/g))) {
    links.push(m[1]);
  }

  return { tags, links };
}

/**
 * Parse a posting line into a Posting object.
 */
function parsePosting(line: string): Posting | null {
  const m = line.match(POSTING_RE);
  if (!m) return null;

  const posting: Posting = { account: m[1] };

  if (m[2] !== undefined && m[3]) {
    posting.amount = parseFloat(m[2].replace(/,/g, ""));
    posting.currency = m[3];
  }

  if (m[4] !== undefined && m[5]) {
    const cost: Cost = {
      number: parseFloat(m[4]),
      currency: m[5],
    };
    posting.cost = cost;
  }

  if (m[6] !== undefined && m[7]) {
    const price: Price = {
      number: parseFloat(m[6]),
      currency: m[7],
    };
    posting.price = price;
  }

  return posting;
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Extract all unique account references from beancount content.
 */
export function extractAccounts(content: string): string[] {
  const accounts = new Set<string>();
  for (const match of Array.from(content.matchAll(ACCOUNT_RE))) {
    accounts.add(match[0]);
  }
  return Array.from(accounts).sort();
}

/**
 * Extract all transactions from beancount content.
 */
export function extractTransactions(content: string): Transaction[] {
  const transactions: Transaction[] = [];
  const lines = content.split("\n");
  let i = 0;

  while (i < lines.length) {
    const headerMatch = lines[i].match(TXN_HEADER_RE);
    if (!headerMatch) {
      i++;
      continue;
    }

    const date = headerMatch[1];
    const flag = headerMatch[2] === "txn" ? "*" : headerMatch[2];
    const headerRest = headerMatch[3];

    const { payee, narration, remainder } = parseQuotedStrings(headerRest);
    const { tags, links } = parseTagsAndLinks(remainder);

    const postings: Posting[] = [];
    const metadata: Record<string, string> = {};
    i++;

    // Parse indented lines (postings and metadata)
    while (i < lines.length && /^\s{2,}\S/.test(lines[i])) {
      const line = lines[i];

      // Check for metadata (key: "value" or key: value)
      const metaMatch = line.match(/^\s{2,}([a-z][a-z0-9_-]*):\s+"?([^"]*)"?\s*$/);
      if (metaMatch) {
        metadata[metaMatch[1]] = metaMatch[2];
        i++;
        continue;
      }

      const posting = parsePosting(line);
      if (posting) {
        postings.push(posting);
      }
      i++;
    }

    const txn: Transaction = { date, flag, narration, postings };
    if (payee !== undefined) txn.payee = payee;
    if (tags.length > 0) txn.tags = tags;
    if (links.length > 0) txn.links = links;
    if (Object.keys(metadata).length > 0) txn.metadata = metadata;

    transactions.push(txn);
  }

  return transactions;
}

/**
 * Parse a beancount ledger file into structured data.
 */
export async function parseLedger(filePath: string): Promise<Ledger> {
  const errors: string[] = [];
  let content: string;

  try {
    content = await readFile(filePath, "utf-8");
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to read file";
    return { accounts: [], transactions: [], errors: [message] };
  }

  try {
    const accounts = extractAccounts(content);
    const transactions = extractTransactions(content);
    return { accounts, transactions, errors };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to parse ledger";
    errors.push(message);
    return { accounts: [], transactions: [], errors };
  }
}
