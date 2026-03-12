import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFile, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseCSV } from "@/import/csv";
import {
  formatTransaction,
  formatOpenAccount,
  writeToLedger,
  type Transaction,
} from "@/beancount/writer";
import { validate } from "@/beancount/validator";
import { extractTransactions } from "@/beancount/parser";

const CSV_FIXTURE = resolve(__dirname, "../fixtures/bank-export.csv");

async function which(cmd: string): Promise<string | null> {
  try {
    const { execaCommand } = await import("execa");
    const result = await execaCommand(`which ${cmd}`);
    return result.stdout.trim();
  } catch {
    return null;
  }
}

describe("import pipeline: CSV → beancount", () => {
  let tempDir: string;
  let ledgerPath: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "clawbooks-import-"));
    ledgerPath = join(tempDir, "imported.beancount");
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("imports CSV transactions and writes a valid beancount file", async () => {
    const hasBeancheck = await which("bean-check");

    // 1. Parse the CSV fixture
    const rows = await parseCSV(CSV_FIXTURE);

    expect(rows).toHaveLength(10);

    // 2. Convert parsed rows to beancount transactions
    const transactions: Transaction[] = rows.map((row) => {
      const isDebit = row.amount < 0;
      const expenseAccount = isDebit
        ? "Expenses:Uncategorized"
        : "Income:Uncategorized";

      return {
        date: row.date,
        narration: row.description,
        postings: [
          {
            account: "Assets:Checking",
            amount: row.amount,
            currency: "USD",
          },
          {
            account: expenseAccount,
            amount: -row.amount,
            currency: "USD",
          },
        ],
      };
    });

    // 3. Build the ledger file
    const accounts = [
      formatOpenAccount("Assets:Checking", "2025-01-01", ["USD"]),
      formatOpenAccount("Expenses:Uncategorized", "2025-01-01"),
      formatOpenAccount("Income:Uncategorized", "2025-01-01"),
    ];

    const parts = [
      'option "operating_currency" "USD"\n',
      accounts.join("\n"),
      "",
      ...transactions.map(formatTransaction),
    ];

    const content = parts.join("\n\n");
    await writeToLedger(ledgerPath, content);

    // 4. Validate with bean-check (if available)
    if (hasBeancheck) {
      const result = await validate(ledgerPath);
      expect(result.valid).toBe(true);
      if (!result.valid) {
        console.error("bean-check errors:", result.errors);
      }
    } else {
      console.log("Skipping bean-check validation: not installed");
    }

    // 5. Parse back and verify
    const written = await readFile(ledgerPath, "utf-8");
    const parsedTxns = extractTransactions(written);

    expect(parsedTxns).toHaveLength(10);

    // Verify first transaction matches the CSV
    const firstTxn = parsedTxns.find((t) => t.date === "2025-01-03");
    expect(firstTxn).toBeDefined();
    expect(firstTxn!.narration).toContain("WHOLE FOODS");

    // Verify salary transaction
    const salaryTxn = parsedTxns.find((t) => t.date === "2025-01-15");
    expect(salaryTxn).toBeDefined();
    expect(salaryTxn!.narration).toContain("ACME CORP");

    // Check that debit amounts are written correctly
    const checkingPosting = firstTxn!.postings.find(
      (p) => p.account === "Assets:Checking",
    );
    expect(checkingPosting).toBeDefined();
    expect(checkingPosting!.amount).toBe(-87.43);
  });
});
