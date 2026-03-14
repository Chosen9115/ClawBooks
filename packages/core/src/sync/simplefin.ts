import type { RawTransaction } from "../import/csv.js";

// ── SimpleFIN API Types ─────────────────────────────────────────────────────

export interface SimpleFinOrg {
  domain: string;
  name: string;
  url?: string;
}

export interface SimpleFinAccount {
  id: string;
  org: SimpleFinOrg;
  name: string;
  currency: string;
  balance: string;
  "available-balance"?: string;
  "balance-date": number;
  transactions: SimpleFinTransaction[];
}

export interface SimpleFinTransaction {
  id: string;
  posted: number;
  amount: string;
  description: string;
  payee?: string;
  memo?: string;
  transacted_at?: number;
}

export interface SimpleFinAccountSet {
  errors: string[];
  accounts: SimpleFinAccount[];
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Exchange a SimpleFIN setup token for a persistent access URL.
 *
 * The setup token is a base64-encoded claim URL. POSTing to the claim URL
 * (with no body) returns the access URL as plain text.
 */
export async function exchangeToken(setupToken: string): Promise<string> {
  const claimUrl = Buffer.from(setupToken, "base64").toString("utf-8");

  const response = await fetch(claimUrl, { method: "POST" });
  if (!response.ok) {
    throw new Error(`Failed to exchange SimpleFIN token: ${response.status}`);
  }

  const accessUrl = await response.text();
  return accessUrl.trim();
}

/**
 * Fetch accounts (with embedded transactions) from SimpleFIN.
 *
 * @param accessUrl - The persistent access URL obtained via exchangeToken
 * @param startDate - Optional start date filter (inclusive)
 * @param endDate   - Optional end date filter (inclusive)
 */
export async function fetchAccounts(
  accessUrl: string,
  startDate?: Date,
  endDate?: Date,
): Promise<SimpleFinAccountSet> {
  const url = new URL(`${accessUrl}/accounts`);

  if (startDate) {
    url.searchParams.set(
      "start-date",
      Math.floor(startDate.getTime() / 1000).toString(),
    );
  }
  if (endDate) {
    url.searchParams.set(
      "end-date",
      Math.floor(endDate.getTime() / 1000).toString(),
    );
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`SimpleFIN fetch failed: ${response.status}`);
  }

  return response.json() as Promise<SimpleFinAccountSet>;
}

/**
 * Convert SimpleFIN transactions into the ClawBooks RawTransaction format
 * used by the import pipeline (dedup, categorizer, writer).
 */
export function convertToRawTransactions(
  sfAccount: SimpleFinAccount,
  mappedBeancountAccount: string,
): RawTransaction[] {
  return sfAccount.transactions.map((sfTxn) => {
    const amount = parseFloat(sfTxn.amount);
    const postedDate = new Date(sfTxn.posted * 1000);
    const dateStr = postedDate.toISOString().slice(0, 10);

    const description = sfTxn.payee
      ? `${sfTxn.payee} - ${sfTxn.description}`
      : sfTxn.description;

    return {
      date: dateStr,
      description,
      amount,
      currency: sfAccount.currency,
      reference: sfTxn.id,
    };
  });
}
