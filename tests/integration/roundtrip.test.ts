import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  formatTransaction,
  formatOpenAccount,
  formatBalanceAssertion,
  writeToLedger,
  type Transaction,
} from "@/beancount/writer";
import { extractAccounts, extractTransactions } from "@/beancount/parser";
import { validate } from "@/beancount/validator";

async function which(cmd: string): Promise<string | null> {
  try {
    const { execaCommand } = await import("execa");
    const result = await execaCommand(`which ${cmd}`);
    return result.stdout.trim();
  } catch {
    return null;
  }
}

describe("round-trip: write → validate → parse", () => {
  let tempDir: string;
  let ledgerPath: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "clawbooks-test-"));
    ledgerPath = join(tempDir, "test.beancount");
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("writes a ledger, validates it, and parses it back", async () => {
    const hasBeancheck = await which("bean-check");

    // 1. Build ledger content using the writer
    const accounts = [
      formatOpenAccount("Assets:Checking", "2025-01-01", ["USD"]),
      formatOpenAccount("Expenses:Groceries", "2025-01-01"),
      formatOpenAccount("Income:Salary", "2025-01-01"),
    ];

    const transactions: Transaction[] = [
      {
        date: "2025-01-15",
        payee: "Acme Corp",
        narration: "January salary",
        postings: [
          { account: "Assets:Checking", amount: 4500.0, currency: "USD" },
          { account: "Income:Salary" },
        ],
      },
      {
        date: "2025-01-20",
        payee: "Whole Foods",
        narration: "Groceries",
        postings: [
          { account: "Expenses:Groceries", amount: 92.5, currency: "USD" },
          { account: "Assets:Checking" },
        ],
      },
    ];

    const balance = formatBalanceAssertion(
      "Assets:Checking",
      "2025-01-31",
      4407.5,
      "USD",
    );

    const parts = [
      'option "operating_currency" "USD"\n',
      accounts.join("\n"),
      "",
      ...transactions.map(formatTransaction),
      "",
      balance,
    ];

    const content = parts.join("\n\n");
    await writeToLedger(ledgerPath, content);

    // 2. Validate with bean-check (skip if not installed)
    if (hasBeancheck) {
      const result = await validate(ledgerPath);
      expect(result.valid).toBe(true);
      if (!result.valid) {
        console.error("bean-check errors:", result.errors);
      }
    } else {
      console.log("Skipping bean-check validation: not installed");
    }

    // 3. Parse the file back
    const written = await readFile(ledgerPath, "utf-8");
    const parsedAccounts = extractAccounts(written);
    const parsedTransactions = extractTransactions(written);

    // 4. Verify parsed data matches what we wrote
    expect(parsedAccounts).toContain("Assets:Checking");
    expect(parsedAccounts).toContain("Expenses:Groceries");
    expect(parsedAccounts).toContain("Income:Salary");
    expect(parsedAccounts).toHaveLength(3);

    expect(parsedTransactions).toHaveLength(2);

    const salaryTxn = parsedTransactions.find(
      (t) => t.narration === "January salary",
    );
    expect(salaryTxn).toBeDefined();
    expect(salaryTxn!.payee).toBe("Acme Corp");
    expect(salaryTxn!.postings).toHaveLength(2);

    const groceryTxn = parsedTransactions.find(
      (t) => t.narration === "Groceries",
    );
    expect(groceryTxn).toBeDefined();
    expect(groceryTxn!.payee).toBe("Whole Foods");

    const expensePosting = groceryTxn!.postings.find(
      (p) => p.account === "Expenses:Groceries",
    );
    expect(expensePosting!.amount).toBe(92.5);
    expect(expensePosting!.currency).toBe("USD");
  });
});
