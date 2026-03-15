import { createReadStream } from "fs";
import { readFile } from "fs/promises";
import { parse } from "csv-parse";

// ── Types ──────────────────────────────────────────────────────────────────

export interface RawTransaction {
  date: string;
  description: string;
  amount: number;
  currency: string;
  reference?: string;
  category?: string;
  balance?: number;
}

export interface BankProfile {
  name: string;
  dateColumn: string;
  descriptionColumn: string;
  amountColumn: string;
  creditColumn?: string;
  debitColumn?: string;
  dateFormat: string;
  skipRows?: number;
  encoding?: string;
}

// ── Built-in Bank Profiles ─────────────────────────────────────────────────

export const BANK_PROFILES: Record<string, BankProfile> = {
  chase: {
    name: "Chase",
    dateColumn: "Posting Date",
    descriptionColumn: "Description",
    amountColumn: "Amount",
    dateFormat: "MM/DD/YYYY",
  },
  bofa: {
    name: "Bank of America",
    dateColumn: "Date",
    descriptionColumn: "Description",
    amountColumn: "Amount",
    dateFormat: "MM/DD/YYYY",
  },
  wellsfargo: {
    name: "Wells Fargo",
    dateColumn: "Date",
    descriptionColumn: "Description",
    amountColumn: "Amount",
    dateFormat: "MM/DD/YYYY",
  },
  amex: {
    name: "American Express",
    dateColumn: "Date",
    descriptionColumn: "Description",
    amountColumn: "Amount",
    dateFormat: "MM/DD/YYYY",
  },
  capitalone: {
    name: "Capital One",
    dateColumn: "Transaction Date",
    descriptionColumn: "Description",
    amountColumn: "",
    creditColumn: "Credit",
    debitColumn: "Debit",
    dateFormat: "YYYY-MM-DD",
  },
  brex: {
    name: "Brex",
    dateColumn: "Date",
    descriptionColumn: "To/From",
    amountColumn: "Amount",
    dateFormat: "MM/DD/YYYY",
  },
  generic: {
    name: "Generic",
    dateColumn: "Date",
    descriptionColumn: "Description",
    amountColumn: "Amount",
    dateFormat: "YYYY-MM-DD",
  },
};

// ── Header signature → profile key mapping ─────────────────────────────────

const HEADER_SIGNATURES: { headers: string[]; profileKey: string }[] = [
  {
    headers: ["Posting Date", "Description", "Amount", "Type", "Balance", "Check or Slip #"],
    profileKey: "chase",
  },
  {
    headers: ["Date", "Description", "Amount", "Running Bal."],
    profileKey: "bofa",
  },
  {
    headers: ["Date", "Amount", "Description"],
    profileKey: "wellsfargo",
  },
  {
    headers: ["Date", "Description", "Amount", "Extended Details", "Appears On Your Statement As"],
    profileKey: "amex",
  },
  {
    headers: ["Transaction Date", "Posted Date", "Card No.", "Description", "Category", "Debit", "Credit"],
    profileKey: "capitalone",
  },
  {
    headers: ["Date", "To/From", "Amount", "Balance", "Memo", "Status"],
    profileKey: "brex",
  },
];

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Read the first few lines of a file and return parsed CSV headers.
 */
async function readHeaders(filePath: string, skipRows = 0): Promise<string[]> {
  const content = await readFile(filePath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim().length > 0);
  const headerLine = lines[skipRows];
  if (!headerLine) return [];

  return new Promise((resolve, reject) => {
    parse(headerLine, { columns: false, trim: true }, (err, records) => {
      if (err) return reject(err);
      resolve(records[0] ?? []);
    });
  });
}

/**
 * Normalize a date string to YYYY-MM-DD based on format hint.
 */
function normalizeDate(raw: string, format: string): string {
  const trimmed = raw.trim();

  if (format === "MM/DD/YYYY") {
    const parts = trimmed.split("/");
    if (parts.length === 3) {
      const [mm, dd, yyyy] = parts;
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
  }

  if (format === "DD/MM/YYYY") {
    const parts = trimmed.split("/");
    if (parts.length === 3) {
      const [dd, mm, yyyy] = parts;
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
  }

  if (format === "YYYY-MM-DD") {
    return trimmed;
  }

  // Fallback: try to parse with Date
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }

  return trimmed;
}

/**
 * Case-insensitive header lookup. Returns the actual header name from the CSV
 * that matches the profile column name.
 */
function findColumn(headers: string[], columnName: string): string | undefined {
  const lower = columnName.toLowerCase();
  return headers.find((h) => h.toLowerCase() === lower);
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Detect which bank a CSV came from by inspecting its header row.
 * Returns a matching BankProfile or null if no match is found.
 */
export async function detectBankFormat(filePath: string): Promise<BankProfile | null> {
  // Try with 0 skip rows first, then with 1 skip row (some banks add a title row)
  for (const skip of [0, 1]) {
    const headers = await readHeaders(filePath, skip);
    if (headers.length === 0) continue;

    const headerSet = new Set(headers.map((h) => h.toLowerCase().trim()));

    for (const sig of HEADER_SIGNATURES) {
      const matchCount = sig.headers.filter((h) => headerSet.has(h.toLowerCase())).length;
      // Require at least 70% of signature headers to match
      if (matchCount / sig.headers.length >= 0.7) {
        const profile = { ...BANK_PROFILES[sig.profileKey] };
        if (skip > 0) profile.skipRows = skip;
        return profile;
      }
    }
  }

  // Fallback: check if generic columns exist
  const headers = await readHeaders(filePath);
  const headerSet = new Set(headers.map((h) => h.toLowerCase().trim()));
  if (headerSet.has("date") && headerSet.has("amount")) {
    // Try to find the best description column
    const descCandidates = ["description", "memo", "to/from", "name", "payee", "narration", "details", "transaction description"];
    const descColumn = descCandidates.find((c) => headerSet.has(c));
    return {
      ...BANK_PROFILES.generic,
      descriptionColumn: descColumn
        ? headers.find((h) => h.toLowerCase().trim() === descColumn) ?? "Description"
        : "Description",
    };
  }

  return null;
}

/**
 * Parse a bank CSV export into an array of RawTransaction objects.
 * If no profile is provided, attempts to auto-detect the bank format.
 */
export async function parseCSV(
  filePath: string,
  profile?: BankProfile,
): Promise<RawTransaction[]> {
  const bankProfile = profile ?? (await detectBankFormat(filePath));
  if (!bankProfile) {
    throw new Error(
      `Unable to detect bank format for ${filePath}. Please provide a BankProfile explicitly.`,
    );
  }

  const skipRows = bankProfile.skipRows ?? 0;
  const content = await readFile(filePath, bankProfile.encoding as BufferEncoding ?? "utf-8");

  return new Promise((resolve, reject) => {
    const transactions: RawTransaction[] = [];

    parse(content, {
      columns: true,
      trim: true,
      skip_empty_lines: true,
      from_line: skipRows + 1, // csv-parse from_line is 1-indexed; +1 skips extra rows before header
      relax_column_count: true,
    })
      .on("data", (row: Record<string, string>) => {
        const dateCol = findColumn(Object.keys(row), bankProfile.dateColumn);
        const descCol = findColumn(Object.keys(row), bankProfile.descriptionColumn);

        if (!dateCol || !descCol) return; // skip malformed rows

        const rawDate = row[dateCol]?.trim();
        const description = row[descCol]?.trim();
        if (!rawDate || !description) return;

        let amount: number;

        if (bankProfile.creditColumn && bankProfile.debitColumn) {
          // Separate credit/debit columns
          const creditCol = findColumn(Object.keys(row), bankProfile.creditColumn);
          const debitCol = findColumn(Object.keys(row), bankProfile.debitColumn);
          const credit = parseFloat((creditCol && row[creditCol] || "").replace(/[,$]/g, "")) || 0;
          const debit = parseFloat((debitCol && row[debitCol] || "").replace(/[,$]/g, "")) || 0;
          amount = credit > 0 ? credit : -debit;
        } else {
          // Single amount column (negative = debit, positive = credit)
          const amtCol = findColumn(Object.keys(row), bankProfile.amountColumn);
          const rawAmt = amtCol ? row[amtCol]?.replace(/[,$]/g, "") : "";
          amount = parseFloat(rawAmt || "0");
          if (isNaN(amount)) amount = 0;
        }

        const txn: RawTransaction = {
          date: normalizeDate(rawDate, bankProfile.dateFormat),
          description,
          amount,
          currency: "USD",
        };

        // Optional fields — pick up common column names
        const refCol = findColumn(Object.keys(row), "Reference") ??
          findColumn(Object.keys(row), "Check or Slip #") ??
          findColumn(Object.keys(row), "Transaction ID");
        if (refCol && row[refCol]?.trim()) {
          txn.reference = row[refCol].trim();
        }

        const catCol = findColumn(Object.keys(row), "Category") ??
          findColumn(Object.keys(row), "Type");
        if (catCol && row[catCol]?.trim()) {
          txn.category = row[catCol].trim();
        }

        const balCol = findColumn(Object.keys(row), "Balance") ??
          findColumn(Object.keys(row), "Running Bal.");
        if (balCol && row[balCol]?.trim()) {
          const bal = parseFloat(row[balCol].replace(/[,$]/g, ""));
          if (!isNaN(bal)) txn.balance = bal;
        }

        transactions.push(txn);
      })
      .on("error", reject)
      .on("end", () => resolve(transactions));
  });
}
