import { createHash } from "crypto";
import type { RawTransaction } from "./csv.js";
import type { Transaction } from "../beancount/writer.js";

// ── Types ──────────────────────────────────────────────────────────────────

export interface DedupResult {
  unique: RawTransaction[];
  duplicates: {
    incoming: RawTransaction;
    existing: Transaction;
    similarity: number;
  }[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Tokenize a description string into lowercase alphanumeric tokens.
 */
function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 0),
  );
}

/**
 * Compute token-overlap similarity between two strings (Jaccard-like).
 * Returns a value between 0 (no overlap) and 1 (identical tokens).
 */
function descriptionSimilarity(a: string, b: string): number {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);

  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }

  const union = new Set([...tokensA, ...tokensB]).size;
  return intersection / union;
}

/**
 * Parse a date string (YYYY-MM-DD) into a Date at midnight UTC.
 */
function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Check if two dates are within ±1 day of each other.
 */
function datesMatch(dateA: string, dateB: string): boolean {
  const a = parseDate(dateA);
  const b = parseDate(dateB);
  const diffMs = Math.abs(a.getTime() - b.getTime());
  const ONE_DAY = 86_400_000;
  return diffMs <= ONE_DAY;
}

/**
 * Extract description from a Transaction (which may store it as narration or payee).
 */
function getExistingDescription(txn: Transaction): string {
  // Transaction type from writer.ts typically has narration and/or payee
  const parts: string[] = [];
  if ("payee" in txn && typeof txn.payee === "string") parts.push(txn.payee);
  if ("narration" in txn && typeof txn.narration === "string") parts.push(txn.narration);
  if ("description" in txn && typeof txn.description === "string") parts.push(txn.description);
  return parts.join(" ").trim();
}

/**
 * Extract the total amount from a Transaction's postings.
 */
function getExistingAmount(txn: Transaction): number | null {
  if ("postings" in txn && Array.isArray(txn.postings) && txn.postings.length > 0) {
    const first = txn.postings[0];
    if (typeof first.amount === "number") return first.amount;
  }
  if ("amount" in txn && typeof txn.amount === "number") return txn.amount;
  return null;
}

/**
 * Extract the date string from a Transaction.
 */
function getExistingDate(txn: Transaction): string {
  if ("date" in txn && typeof txn.date === "string") return txn.date;
  return "";
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Create a stable fingerprint hash for a transaction based on
 * date, amount, and normalized description.
 */
export function hashTransaction(txn: RawTransaction): string {
  const normalized = txn.description
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();

  const payload = `${txn.date}|${txn.amount.toFixed(2)}|${normalized}`;
  return createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

/**
 * Compare incoming transactions against existing ones to find duplicates.
 *
 * A transaction is considered a duplicate if:
 * 1. Dates match within ±1 day
 * 2. Amounts are exactly equal
 * 3. Description similarity (token overlap) is above the threshold
 *
 * @param incoming - New transactions to check
 * @param existing - Already-imported transactions
 * @param similarityThreshold - Minimum description similarity to flag as duplicate (default 0.4)
 */
export function findDuplicates(
  incoming: RawTransaction[],
  existing: Transaction[],
  similarityThreshold = 0.4,
): DedupResult {
  const unique: RawTransaction[] = [];
  const duplicates: DedupResult["duplicates"] = [];

  for (const inc of incoming) {
    let bestMatch: { txn: Transaction; similarity: number } | null = null;

    for (const ext of existing) {
      const extDate = getExistingDate(ext);
      const extAmount = getExistingAmount(ext);
      const extDesc = getExistingDescription(ext);

      // Must have matching date and amount
      if (!extDate || extAmount === null) continue;
      if (!datesMatch(inc.date, extDate)) continue;
      if (Math.abs(inc.amount - extAmount) > 0.005) continue; // allow tiny float drift

      // Compute description similarity
      const sim = descriptionSimilarity(inc.description, extDesc);

      if (sim >= similarityThreshold) {
        if (!bestMatch || sim > bestMatch.similarity) {
          bestMatch = { txn: ext, similarity: sim };
        }
      }
    }

    if (bestMatch) {
      duplicates.push({
        incoming: inc,
        existing: bestMatch.txn,
        similarity: bestMatch.similarity,
      });
    } else {
      unique.push(inc);
    }
  }

  return { unique, duplicates };
}
