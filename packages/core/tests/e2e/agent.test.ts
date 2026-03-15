import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { executeTool, type WorkspaceConfig } from "@/agent/tools";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function which(cmd: string): Promise<string | null> {
  try {
    const { execaCommand } = await import("execa");
    const result = await execaCommand(`which ${cmd}`);
    return result.stdout.trim();
  } catch {
    return null;
  }
}

/** Minimal valid beancount ledger with pad + balance for a realistic starting point. */
function seedLedger(): string {
  return [
    'option "operating_currency" "USD"',
    "",
    "2025-01-01 open Assets:Checking  USD",
    "2025-01-01 open Expenses:Groceries",
    "2025-01-01 open Income:Salary",
    "2025-01-01 open Equity:Opening-Balances",
    "",
    "2025-01-01 pad Assets:Checking Equity:Opening-Balances",
    "2025-01-02 balance Assets:Checking  1000.00 USD",
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("E2E agent tool execution", () => {
  let tempDir: string;
  let ledgerPath: string;
  let workspace: WorkspaceConfig;
  let hasBeancheck: string | null;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "clawbooks-e2e-"));
    ledgerPath = join(tempDir, "main.beancount");
    await writeFile(ledgerPath, seedLedger(), "utf-8");

    workspace = {
      ledgerPath,
      workspacePath: tempDir,
      importPath: join(tempDir, "import"),
    };

    hasBeancheck = await which("bean-check");
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  // -----------------------------------------------------------------------
  // validate_ledger
  // -----------------------------------------------------------------------

  describe("validate_ledger", () => {
    it("reports a valid ledger", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      const result = await executeTool("validate_ledger", {}, workspace);
      expect(result).toContain("valid");
      expect(result).toContain("no errors");
    });

    it("reports errors for an invalid ledger", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      // Write something invalid — transaction against an unopened account
      await writeFile(
        ledgerPath,
        seedLedger() +
          '\n2025-02-01 * "Bad" "Broken"\n  Expenses:NonExistent  50.00 USD\n  Assets:Checking\n',
        "utf-8",
      );

      const result = await executeTool("validate_ledger", {}, workspace);
      expect(result).toContain("error");
    });
  });

  // -----------------------------------------------------------------------
  // add_transaction
  // -----------------------------------------------------------------------

  describe("add_transaction", () => {
    it("appends a transaction and validates", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      const result = await executeTool(
        "add_transaction",
        {
          date: "2025-01-15",
          payee: "Whole Foods",
          narration: "Weekly groceries",
          postings: [
            { account: "Expenses:Groceries", amount: 85.5, currency: "USD" },
            { account: "Assets:Checking" },
          ],
        },
        workspace,
      );

      expect(result).toContain("Transaction added");
      expect(result).toContain("Whole Foods");

      // Verify the file actually contains the new transaction
      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toContain("Whole Foods");
      expect(content).toContain("Expenses:Groceries");
      expect(content).toContain("85.50 USD");
    });

    it("reports validation errors for bad transactions", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      const result = await executeTool(
        "add_transaction",
        {
          date: "2025-01-15",
          payee: "Mystery",
          narration: "Unknown account",
          postings: [
            { account: "Expenses:DoesNotExist", amount: 25.0, currency: "USD" },
            { account: "Assets:Checking" },
          ],
        },
        workspace,
      );

      // The transaction should be reverted since the account doesn't exist
      expect(result).toContain("REVERTED");
    });
  });

  // -----------------------------------------------------------------------
  // open_account
  // -----------------------------------------------------------------------

  describe("open_account", () => {
    it("opens a new account", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      const result = await executeTool(
        "open_account",
        {
          account: "Expenses:Food:Restaurants",
          date: "2025-01-01",
          currencies: ["USD"],
        },
        workspace,
      );

      expect(result).toContain("Account opened");
      expect(result).toContain("Expenses:Food:Restaurants");

      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toContain("open Expenses:Food:Restaurants");
    });

    it("opens an account without specifying currencies", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }

      const result = await executeTool(
        "open_account",
        {
          account: "Expenses:Travel",
          date: "2025-01-01",
        },
        workspace,
      );

      expect(result).toContain("Account opened");
      expect(result).toContain("Expenses:Travel");
    });
  });

  // -----------------------------------------------------------------------
  // check_balance
  // -----------------------------------------------------------------------

  describe("check_balance", () => {
    it("queries balance for a specific account", async () => {
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) {
        console.log("Skipping: bean-query not installed");
        return;
      }

      const result = await executeTool(
        "check_balance",
        { account: "Assets:Checking" },
        workspace,
      );

      // The seed ledger pads to 1000 USD, so we should see that
      expect(result).toContain("Assets:Checking");
    });

    it("queries all balances when no account specified", async () => {
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) {
        console.log("Skipping: bean-query not installed");
        return;
      }

      const result = await executeTool("check_balance", {}, workspace);

      // Should return some output (at least the padded checking balance)
      expect(result.length).toBeGreaterThan(0);
    });
  });

  // -----------------------------------------------------------------------
  // list_accounts
  // -----------------------------------------------------------------------

  describe("list_accounts", () => {
    it("lists all accounts", async () => {
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) {
        console.log("Skipping: bean-query not installed");
        return;
      }

      const result = await executeTool("list_accounts", {}, workspace);

      // bean-query only returns accounts with transactions (pad creates postings for Checking + Opening-Balances)
      expect(result).toContain("Assets:Checking");
      expect(result).toContain("Equity:Opening-Balances");
    });

    it("filters accounts by prefix", async () => {
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) {
        console.log("Skipping: bean-query not installed");
        return;
      }

      const result = await executeTool(
        "list_accounts",
        { filter: "Expenses:" },
        workspace,
      );

      // Expenses:Groceries has no transactions in seed — add one first to test filter
      // For now just verify the command doesn't error
      expect(result).not.toContain("Assets:Checking");
    });
  });

  // -----------------------------------------------------------------------
  // unknown tool
  // -----------------------------------------------------------------------

  it("returns an error for unknown tools", async () => {
    const result = await executeTool("nonexistent_tool", {}, workspace);
    expect(result).toContain("Unknown tool");
  });

  // -----------------------------------------------------------------------
  // multi-step: open account, add transaction, check balance
  // -----------------------------------------------------------------------

  describe("multi-step pipeline", () => {
    it("opens account, adds transaction, then checks balance", async () => {
      if (!hasBeancheck) {
        console.log("Skipping: bean-check not installed");
        return;
      }
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) {
        console.log("Skipping: bean-query not installed");
        return;
      }

      // Step 1: Open a new expense account
      const openResult = await executeTool(
        "open_account",
        { account: "Expenses:Coffee", date: "2025-01-01" },
        workspace,
      );
      expect(openResult).toContain("Account opened");

      // Step 2: Add a transaction using the new account
      const txnResult = await executeTool(
        "add_transaction",
        {
          date: "2025-01-20",
          payee: "Blue Bottle",
          narration: "Morning coffee",
          postings: [
            { account: "Expenses:Coffee", amount: 5.75, currency: "USD" },
            { account: "Assets:Checking" },
          ],
        },
        workspace,
      );
      expect(txnResult).toContain("Transaction added");

      // Step 3: Check the balance reflects the transaction
      const balanceResult = await executeTool(
        "check_balance",
        { account: "Expenses:Coffee" },
        workspace,
      );
      expect(balanceResult).toContain("Expenses:Coffee");

      // Step 4: Validate the full ledger is still clean
      const validateResult = await executeTool(
        "validate_ledger",
        {},
        workspace,
      );
      expect(validateResult).toContain("valid");
      expect(validateResult).toContain("no errors");
    });
  });
});
