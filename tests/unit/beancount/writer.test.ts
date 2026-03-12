import { describe, it, expect } from "vitest";
import {
  formatTransaction,
  formatBalanceAssertion,
  formatOpenAccount,
  type Transaction,
} from "@/beancount/writer";

describe("formatTransaction", () => {
  it("produces valid beancount syntax with payee and narration", () => {
    const txn: Transaction = {
      date: "2025-01-15",
      narration: "Morning latte",
      payee: "Coffee Shop",
      postings: [
        { account: "Expenses:Food:Coffee", amount: 4.5, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain('2025-01-15 * "Coffee Shop" "Morning latte"');
    expect(result).toContain("  Expenses:Food:Coffee  4.50 USD");
    expect(result).toContain("  Assets:Checking");
  });

  it("produces valid syntax without payee", () => {
    const txn: Transaction = {
      date: "2025-02-01",
      narration: "Transfer to savings",
      postings: [
        { account: "Assets:Savings", amount: 500, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain('2025-02-01 * "Transfer to savings"');
    // Should NOT have two quoted strings (no payee)
    expect(result).not.toMatch(/"\s+".+"\s+"/);
  });

  it("includes tags on the header line", () => {
    const txn: Transaction = {
      date: "2025-01-20",
      narration: "Team lunch",
      payee: "Restaurant",
      tags: ["business", "meals"],
      postings: [
        { account: "Expenses:Meals", amount: 85.0, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain("#business");
    expect(result).toContain("#meals");
    // Tags should be on the first line
    const header = result.split("\n")[0];
    expect(header).toContain("#business");
    expect(header).toContain("#meals");
  });

  it("includes links on the header line", () => {
    const txn: Transaction = {
      date: "2025-03-01",
      narration: "Invoice payment",
      tags: ["client"],
      links: ["inv-2025-001"],
      postings: [
        { account: "Assets:Checking", amount: 2000, currency: "USD" },
        { account: "Income:Consulting" },
      ],
    };

    const result = formatTransaction(txn);
    const header = result.split("\n")[0];
    expect(header).toContain("#client");
    expect(header).toContain("^inv-2025-001");
  });

  it("handles multiple postings with amounts", () => {
    const txn: Transaction = {
      date: "2025-01-10",
      narration: "Split expense",
      postings: [
        { account: "Expenses:Food", amount: 30.0, currency: "USD" },
        { account: "Expenses:Drinks", amount: 15.0, currency: "USD" },
        { account: "Assets:Checking", amount: -45.0, currency: "USD" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain("  Expenses:Food  30.00 USD");
    expect(result).toContain("  Expenses:Drinks  15.00 USD");
    expect(result).toContain("  Assets:Checking  -45.00 USD");
  });

  it("handles posting with omitted amount for auto-balancing", () => {
    const txn: Transaction = {
      date: "2025-01-12",
      narration: "Groceries",
      payee: "Whole Foods",
      postings: [
        { account: "Expenses:Groceries", amount: 92.31, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    const lines = result.split("\n");
    const checkingLine = lines.find((l) => l.includes("Assets:Checking"));
    expect(checkingLine).toBe("  Assets:Checking");
  });

  it("uses the provided flag instead of default *", () => {
    const txn: Transaction = {
      date: "2025-01-08",
      flag: "!",
      narration: "Pending charge",
      postings: [
        { account: "Expenses:Food", amount: 12.0, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain('2025-01-08 ! "Pending charge"');
  });

  it("escapes special characters in payee and narration", () => {
    const txn: Transaction = {
      date: "2025-01-09",
      payee: 'Joe\'s "Diner"',
      narration: "Lunch with backslash\\test",
      postings: [
        { account: "Expenses:Dining", amount: 25.0, currency: "USD" },
        { account: "Assets:Checking" },
      ],
    };

    const result = formatTransaction(txn);
    expect(result).toContain('\\"Diner\\"');
    expect(result).toContain("backslash\\\\test");
  });
});

describe("formatBalanceAssertion", () => {
  it("formats a balance assertion correctly", () => {
    const result = formatBalanceAssertion(
      "Assets:Checking",
      "2025-01-31",
      1234.56,
      "USD",
    );
    expect(result).toBe(
      "2025-01-31 balance Assets:Checking  1234.56 USD",
    );
  });

  it("formats zero balance", () => {
    const result = formatBalanceAssertion(
      "Assets:Savings",
      "2025-02-01",
      0,
      "USD",
    );
    expect(result).toBe(
      "2025-02-01 balance Assets:Savings  0.00 USD",
    );
  });

  it("formats negative balance", () => {
    const result = formatBalanceAssertion(
      "Liabilities:CreditCard",
      "2025-03-01",
      -542.89,
      "USD",
    );
    expect(result).toBe(
      "2025-03-01 balance Liabilities:CreditCard  -542.89 USD",
    );
  });
});

describe("formatOpenAccount", () => {
  it("formats open directive without currencies", () => {
    const result = formatOpenAccount("Assets:Checking", "2025-01-01");
    expect(result).toBe("2025-01-01 open Assets:Checking");
  });

  it("formats open directive with single currency", () => {
    const result = formatOpenAccount("Assets:Checking", "2025-01-01", [
      "USD",
    ]);
    expect(result).toBe("2025-01-01 open Assets:Checking  USD");
  });

  it("formats open directive with multiple currencies", () => {
    const result = formatOpenAccount("Assets:Brokerage", "2025-01-01", [
      "USD",
      "EUR",
      "AAPL",
    ]);
    expect(result).toBe(
      "2025-01-01 open Assets:Brokerage  USD,EUR,AAPL",
    );
  });
});
