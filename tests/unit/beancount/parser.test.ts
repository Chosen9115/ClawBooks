import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractAccounts, extractTransactions } from "@/beancount/parser";

const FIXTURE_PATH = resolve(__dirname, "../../fixtures/sample.beancount");

async function loadFixture(): Promise<string> {
  return readFile(FIXTURE_PATH, "utf-8");
}

describe("extractAccounts", () => {
  it("finds all opened accounts in the sample file", async () => {
    const content = await loadFixture();
    const accounts = extractAccounts(content);

    expect(accounts).toContain("Assets:Checking");
    expect(accounts).toContain("Assets:Savings");
    expect(accounts).toContain("Expenses:Groceries");
    expect(accounts).toContain("Expenses:Rent");
    expect(accounts).toContain("Expenses:Dining");
    expect(accounts).toContain("Income:Salary");
    expect(accounts).toContain("Equity:Opening-Balances");
  });

  it("returns exactly 7 accounts from the sample file", async () => {
    const content = await loadFixture();
    const accounts = extractAccounts(content);
    expect(accounts).toHaveLength(7);
  });

  it("returns an empty array for content with no open directives", () => {
    const content = `
option "title" "Empty"
; Just a comment, no accounts
`;
    const accounts = extractAccounts(content);
    expect(accounts).toHaveLength(0);
  });
});

describe("extractTransactions", () => {
  it("parses all transactions from the sample file", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    // The sample file has 10 transactions
    expect(transactions.length).toBe(10);
  });

  it("parses transaction dates correctly", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const dates = transactions.map((t) => t.date);
    expect(dates).toContain("2025-01-05");
    expect(dates).toContain("2025-01-15");
    expect(dates).toContain("2025-03-05");
  });

  it("parses payee and narration", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const groceryTxn = transactions.find((t) => t.date === "2025-01-05");
    expect(groceryTxn).toBeDefined();
    expect(groceryTxn!.payee).toBe("Whole Foods");
    expect(groceryTxn!.narration).toBe("Weekly groceries");
  });

  it("handles transactions without a payee", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const transferTxn = transactions.find(
      (t) => t.date === "2025-01-18" && t.narration === "Transfer to savings",
    );
    expect(transferTxn).toBeDefined();
    expect(transferTxn!.payee).toBeUndefined();
  });

  it("parses postings with amounts", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const rentTxn = transactions.find(
      (t) => t.payee === "Landlord LLC" && t.date === "2025-01-10",
    );
    expect(rentTxn).toBeDefined();
    expect(rentTxn!.postings).toHaveLength(2);

    const expensePosting = rentTxn!.postings.find((p) =>
      p.account === "Expenses:Rent",
    );
    expect(expensePosting).toBeDefined();
    expect(expensePosting!.amount).toBe(1800.0);
    expect(expensePosting!.currency).toBe("USD");
  });

  it("parses postings with omitted amounts", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const groceryTxn = transactions.find((t) => t.date === "2025-01-05");
    const autoPosting = groceryTxn!.postings.find(
      (p) => p.account === "Assets:Checking",
    );
    expect(autoPosting).toBeDefined();
    expect(autoPosting!.amount).toBeUndefined();
  });

  it("parses tags", async () => {
    const content = await loadFixture();
    const transactions = extractTransactions(content);

    const diningTxn = transactions.find((t) => t.payee === "Sushi Palace");
    expect(diningTxn).toBeDefined();
    expect(diningTxn!.tags).toContain("dining");
  });
});
