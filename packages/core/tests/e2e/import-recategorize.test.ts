import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, writeFile, mkdir } from "node:fs/promises";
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

/**
 * Seed a ledger that mimics the CSV import result:
 * - Base accounts are opened (Assets:Checking, Expenses:Uncategorized, Income:Uncategorized)
 * - Imported transactions with metadata
 * - Mix of expenses and income
 */
function seedImportedLedger(): string {
  return [
    'option "operating_currency" "USD"',
    "",
    "2026-02-02 open Assets:Checking  USD",
    "2026-02-02 open Expenses:Uncategorized  USD",
    "2026-02-02 open Income:Uncategorized  USD",
    "",
    '2026-02-26 * "Bopp & Guecia" "Payment" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Expenses:Uncategorized  3994.50 USD",
    "  Assets:Checking",
    "",
    '2026-02-26 * "ICALIA INC" "Deposit" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Income:Uncategorized  -1990.50 USD",
    "  Assets:Checking",
    "",
    '2026-02-25 * "STRIPE" "Deposit" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Income:Uncategorized  -96.50 USD",
    "  Assets:Checking",
    "",
    '2026-02-20 * "STRIPE" "Deposit" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Income:Uncategorized  -350.81 USD",
    "  Assets:Checking",
    "",
    '2026-02-13 * "EVERLANCE INC" "Deposit" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Income:Uncategorized  -57307.50 USD",
    "  Assets:Checking",
    "",
    '2026-02-09 * "MAGIC PATTERNS" "Payment" #imported',
    '  imported-at: "2026-03-15T00:00:00.000Z"',
    '  import-source: "csv"',
    "  Expenses:Uncategorized  19.00 USD",
    "  Assets:Checking",
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Import → Recategorize workflow", () => {
  let tempDir: string;
  let ledgerPath: string;
  let workspace: WorkspaceConfig;
  let hasBeancheck: string | null;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "clawbooks-recat-"));
    ledgerPath = join(tempDir, "main.beancount");
    await writeFile(ledgerPath, seedImportedLedger(), "utf-8");
    await mkdir(join(tempDir, "import"), { recursive: true });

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
  // Account name validation
  // -----------------------------------------------------------------------

  describe("account name validation", () => {
    it("rejects account names with spaces", async () => {
      const result = await executeTool(
        "open_account",
        { account: "Income:Partnership Services" },
        workspace,
      );
      expect(result).toContain("Invalid account name");
      expect(result).toContain("NO SPACES");
    });

    it("rejects account names starting lowercase", async () => {
      const result = await executeTool(
        "open_account",
        { account: "Income:partnershipServices" },
        workspace,
      );
      expect(result).toContain("Invalid account name");
    });

    it("accepts valid CamelCase account names", async () => {
      if (!hasBeancheck) return;
      const result = await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation", date: "2026-02-02" },
        workspace,
      );
      expect(result).toContain("Account opened");
      expect(result).toContain("bean-check passed");
    });

    it("rejects names in recategorize_transaction too", async () => {
      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "ICALIA INC",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:Staff Augmentation",
        },
        workspace,
      );
      expect(result).toContain("Invalid account name");
    });
  });

  // -----------------------------------------------------------------------
  // open_account — date handling
  // -----------------------------------------------------------------------

  describe("open_account date handling", () => {
    it("defaults to earliest open date in ledger (not today)", async () => {
      if (!hasBeancheck) return;

      const result = await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );
      expect(result).toContain("Account opened");
      expect(result).toContain("2026-02-02"); // matches earliest open

      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toContain("2026-02-02 open Income:StaffAugmentation");
    });

    it("inserts open directive BEFORE first transaction", async () => {
      if (!hasBeancheck) return;

      await executeTool(
        "open_account",
        { account: "Income:NewAccount" },
        workspace,
      );

      const content = await readFile(ledgerPath, "utf-8");
      const lines = content.split("\n");

      const openIdx = lines.findIndex((l) => l.includes("open Income:NewAccount"));
      const firstTxnIdx = lines.findIndex((l) => /^\d{4}-\d{2}-\d{2}\s+\*/.test(l));

      expect(openIdx).toBeLessThan(firstTxnIdx);
    });

    it("prevents duplicate open directives", async () => {
      if (!hasBeancheck) return;

      const result1 = await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );
      expect(result1).toContain("Account opened");

      const result2 = await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );
      expect(result2).toContain("already open");
    });

    it("fixes open date if account was opened too late", async () => {
      if (!hasBeancheck) return;

      // Manually add an account opened "too late" (after transactions)
      const content = await readFile(ledgerPath, "utf-8");
      await writeFile(
        ledgerPath,
        content + "\n2026-12-31 open Income:LateAccount\n",
        "utf-8",
      );

      // Now open_account should detect and fix the date
      const result = await executeTool(
        "open_account",
        { account: "Income:LateAccount" },
        workspace,
      );
      expect(result).toContain("open date updated");
      expect(result).toContain("2026-02-02");
    });
  });

  // -----------------------------------------------------------------------
  // recategorize_transaction
  // -----------------------------------------------------------------------

  describe("recategorize_transaction", () => {
    it("recategorizes an income transaction in-place", async () => {
      if (!hasBeancheck) return;

      // Open the target account first
      await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );

      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "ICALIA INC",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:StaffAugmentation",
        },
        workspace,
      );

      expect(result).toContain("Recategorized");
      expect(result).toContain("bean-check passed");

      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toContain("Income:StaffAugmentation  -1990.50 USD");
      expect(content).toContain('recategorized-by: "ai-agent"');
      expect(content).toContain('previous-account: "Income:Uncategorized"');
    });

    it("matches payee case-insensitively", async () => {
      if (!hasBeancheck) return;

      await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );

      // Use lowercase payee — should still match "ICALIA INC"
      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "icalia inc",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:StaffAugmentation",
        },
        workspace,
      );

      expect(result).toContain("Recategorized");
      expect(result).toContain("bean-check passed");
    });

    it("auto-reverts on bean-check failure", async () => {
      if (!hasBeancheck) return;

      // DON'T open the account — recategorize should fail and revert
      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "ICALIA INC",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:DoesNotExist",
        },
        workspace,
      );

      expect(result).toContain("REVERTED");

      // Verify the original content is preserved
      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toContain("Income:Uncategorized  -1990.50 USD");
      expect(content).not.toContain("Income:DoesNotExist");
    });

    it("recategorizes multiple STRIPE transactions on different dates", async () => {
      if (!hasBeancheck) return;

      await executeTool(
        "open_account",
        { account: "Income:Stripe" },
        workspace,
      );

      // Recategorize STRIPE on 2026-02-25
      const result1 = await executeTool(
        "recategorize_transaction",
        {
          payee: "STRIPE",
          date: "2026-02-25",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:Stripe",
        },
        workspace,
      );
      expect(result1).toContain("Recategorized");

      // Recategorize STRIPE on 2026-02-20
      const result2 = await executeTool(
        "recategorize_transaction",
        {
          payee: "STRIPE",
          date: "2026-02-20",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:Stripe",
        },
        workspace,
      );
      expect(result2).toContain("Recategorized");

      // Verify both were changed
      const content = await readFile(ledgerPath, "utf-8");
      // Both STRIPE entries should now have Income:Stripe
      const stripeLines = content.split("\n").filter((l) => l.includes("Income:Stripe"));
      expect(stripeLines.length).toBeGreaterThanOrEqual(2);

      // Validate the whole ledger
      const valResult = await executeTool("validate_ledger", {}, workspace);
      expect(valResult).toContain("valid");
      expect(valResult).toContain("no errors");
    });

    it("does not match wrong payee", async () => {
      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "NONEXISTENT CORP",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:Whatever",
        },
        workspace,
      );
      expect(result).toContain("No transaction found");
    });

    it("does not match wrong date", async () => {
      const result = await executeTool(
        "recategorize_transaction",
        {
          payee: "ICALIA INC",
          date: "2023-10-01",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:Whatever",
        },
        workspace,
      );
      expect(result).toContain("No transaction found");
    });
  });

  // -----------------------------------------------------------------------
  // categorize_transactions — discovery
  // -----------------------------------------------------------------------

  describe("categorize_transactions", () => {
    it("finds uncategorized transactions", async () => {
      if (!hasBeancheck) return;
      const hasBeanquery = await which("bean-query");
      if (!hasBeanquery) return;

      const result = await executeTool(
        "categorize_transactions",
        { limit: 10 },
        workspace,
      );

      expect(result).toContain("uncategorized");
      // Should show exact payee names for copy-paste
      expect(result).toContain('payee="ICALIA INC"');
      expect(result).toContain('payee="STRIPE"');
      expect(result).toContain('payee="Bopp & Guecia"');
      expect(result).toContain("date=2026-02-26");
      // Should instruct to use recategorize_transaction
      expect(result).toContain("recategorize_transaction");
      expect(result).toContain("Do NOT create new transactions");
    });

    it("reports zero when all are categorized", async () => {
      if (!hasBeancheck) return;

      // Open accounts and recategorize everything
      await executeTool("open_account", { account: "Expenses:Legal" }, workspace);
      await executeTool("open_account", { account: "Income:StaffAugmentation" }, workspace);
      await executeTool("open_account", { account: "Income:Stripe" }, workspace);
      await executeTool("open_account", { account: "Income:Subscription" }, workspace);
      await executeTool("open_account", { account: "Expenses:Software" }, workspace);

      await executeTool("recategorize_transaction", {
        payee: "Bopp & Guecia", date: "2026-02-26",
        oldAccount: "Expenses:Uncategorized", newAccount: "Expenses:Legal",
      }, workspace);
      await executeTool("recategorize_transaction", {
        payee: "ICALIA INC", date: "2026-02-26",
        oldAccount: "Income:Uncategorized", newAccount: "Income:StaffAugmentation",
      }, workspace);
      await executeTool("recategorize_transaction", {
        payee: "STRIPE", date: "2026-02-25",
        oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe",
      }, workspace);
      await executeTool("recategorize_transaction", {
        payee: "STRIPE", date: "2026-02-20",
        oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe",
      }, workspace);
      await executeTool("recategorize_transaction", {
        payee: "EVERLANCE INC", date: "2026-02-13",
        oldAccount: "Income:Uncategorized", newAccount: "Income:Subscription",
      }, workspace);
      await executeTool("recategorize_transaction", {
        payee: "MAGIC PATTERNS", date: "2026-02-09",
        oldAccount: "Expenses:Uncategorized", newAccount: "Expenses:Software",
      }, workspace);

      const result = await executeTool("categorize_transactions", {}, workspace);
      expect(result).toContain("All transactions are already categorized");
    });
  });

  // -----------------------------------------------------------------------
  // Full workflow: open → recategorize → validate → audit
  // -----------------------------------------------------------------------

  describe("full recategorization workflow", () => {
    it("open account → recategorize → ledger valid → audit metadata present", async () => {
      if (!hasBeancheck) return;

      // Step 1: Open the target account
      const openResult = await executeTool(
        "open_account",
        { account: "Income:StaffAugmentation" },
        workspace,
      );
      expect(openResult).toContain("Account opened");
      expect(openResult).toContain("bean-check passed");

      // Step 2: Recategorize
      const recatResult = await executeTool(
        "recategorize_transaction",
        {
          payee: "ICALIA INC",
          date: "2026-02-26",
          oldAccount: "Income:Uncategorized",
          newAccount: "Income:StaffAugmentation",
        },
        workspace,
      );
      expect(recatResult).toContain("Recategorized");
      expect(recatResult).toContain("bean-check passed");

      // Step 3: Validate entire ledger
      const valResult = await executeTool("validate_ledger", {}, workspace);
      expect(valResult).toContain("valid");
      expect(valResult).toContain("no errors");

      // Step 4: Verify audit metadata in file
      const content = await readFile(ledgerPath, "utf-8");

      // Original import metadata still present
      expect(content).toContain('imported-at: "2026-03-15T00:00:00.000Z"');
      expect(content).toContain('import-source: "csv"');

      // Recategorization audit trail
      expect(content).toContain("recategorized-at:");
      expect(content).toContain('recategorized-by: "ai-agent"');
      expect(content).toContain('previous-account: "Income:Uncategorized"');

      // The account was actually changed
      expect(content).toContain("Income:StaffAugmentation  -1990.50 USD");
      // ICALIA INC posting should be StaffAugmentation, not Uncategorized
      // (previous-account metadata will still mention Uncategorized, which is correct)
      const icaliaSection = content.split("ICALIA INC")[1]?.split("\n\n")[0] ?? "";
      expect(icaliaSection).toContain("Income:StaffAugmentation  -1990.50 USD");
      expect(icaliaSection).not.toMatch(/^\s+Income:Uncategorized\s+-?\d/m);

      // No duplicate transactions — only one ICALIA INC entry
      const icaliaLines = content.split("\n").filter((l) => l.includes('"ICALIA INC"'));
      expect(icaliaLines).toHaveLength(1);
    });
  });

  // -----------------------------------------------------------------------
  // batch_recategorize
  // -----------------------------------------------------------------------

  describe("batch_recategorize", () => {
    it("recategorizes multiple transactions in one call", async () => {
      if (!hasBeancheck) return;

      // Batch recategorize all 3 STRIPE-like transactions to Income:Stripe
      // (2 STRIPE + 1 EVERLANCE = 3 total, but spec says 3 STRIPE — we have 2 STRIPE txns + EVERLANCE)
      const result = await executeTool(
        "batch_recategorize",
        {
          changes: [
            { payee: "STRIPE", date: "2026-02-25", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
            { payee: "STRIPE", date: "2026-02-20", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
            { payee: "EVERLANCE INC", date: "2026-02-13", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
          ],
        },
        workspace,
      );

      expect(result).toContain("3/3");
      expect(result).toContain("bean-check passed");

      // Verify all 3 were changed
      const content = await readFile(ledgerPath, "utf-8");
      const stripeLines = content.split("\n").filter((l) => l.includes("Income:Stripe") && !l.includes("open "));
      expect(stripeLines).toHaveLength(3);
    });

    it("auto-opens new accounts that don't exist", async () => {
      if (!hasBeancheck) return;

      // Income:Stripe doesn't exist yet — batch_recategorize should auto-open it
      const result = await executeTool(
        "batch_recategorize",
        {
          changes: [
            { payee: "STRIPE", date: "2026-02-25", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
          ],
        },
        workspace,
      );

      expect(result).toContain("bean-check passed");
      expect(result).toContain("1/1");

      const content = await readFile(ledgerPath, "utf-8");
      // The account should have been auto-opened
      expect(content).toContain("open Income:Stripe");
      // And the transaction should use it
      expect(content).toContain("Income:Stripe  -96.50 USD");
    });

    it("handles mixed success/failure (some payees found, some not)", async () => {
      if (!hasBeancheck) return;

      const result = await executeTool(
        "batch_recategorize",
        {
          changes: [
            { payee: "STRIPE", date: "2026-02-25", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
            { payee: "NONEXISTENT CORP", date: "2026-02-26", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
            { payee: "STRIPE", date: "2026-02-20", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
          ],
        },
        workspace,
      );

      expect(result).toContain("2/3");
      expect(result).toContain("bean-check passed");
      expect(result).toContain("NOT FOUND");
      expect(result).toContain("1 not found");
    });

    it("auto-reverts entire batch on bean-check failure", async () => {
      if (!hasBeancheck) return;

      const before = await readFile(ledgerPath, "utf-8");

      // Sabotage: write a broken ledger state that will fail bean-check
      // We do this by adding a line that will break when combined with the batch changes
      await writeFile(
        ledgerPath,
        before + "\n2026-02-01 open Income:Stripe  EUR\n",
        "utf-8",
      );

      // Now try to recategorize a USD transaction into Income:Stripe opened as EUR-only
      const result = await executeTool(
        "batch_recategorize",
        {
          changes: [
            { payee: "STRIPE", date: "2026-02-25", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe" },
          ],
        },
        workspace,
      );

      expect(result).toContain("REVERTED");

      // The file should be back to what it was before batch_recategorize ran
      // (including our sabotage line, since that was the snapshot)
      const after = await readFile(ledgerPath, "utf-8");
      expect(after).toContain("Income:Uncategorized  -96.50 USD");
      expect(after).not.toContain("Income:Stripe  -96.50 USD");
    });

    it("validates account names before attempting", async () => {
      const result = await executeTool(
        "batch_recategorize",
        {
          changes: [
            { payee: "STRIPE", date: "2026-02-25", oldAccount: "Income:Uncategorized", newAccount: "Income:Stripe Payments" },
          ],
        },
        workspace,
      );

      expect(result).toContain("Invalid account name");

      // Ledger should be untouched
      const content = await readFile(ledgerPath, "utf-8");
      expect(content).toBe(seedImportedLedger());
    });
  });

  // -----------------------------------------------------------------------
  // add_transaction — auto-revert
  // -----------------------------------------------------------------------

  describe("add_transaction auto-revert", () => {
    it("reverts transaction if bean-check fails", async () => {
      if (!hasBeancheck) return;

      const before = await readFile(ledgerPath, "utf-8");

      const result = await executeTool(
        "add_transaction",
        {
          date: "2026-02-26",
          payee: "Test",
          narration: "Bad transaction",
          postings: [
            { account: "Expenses:DoesNotExist", amount: 100, currency: "USD" },
            { account: "Assets:Checking" },
          ],
        },
        workspace,
      );

      expect(result).toContain("REVERTED");

      // File should be identical to before
      const after = await readFile(ledgerPath, "utf-8");
      expect(after).toBe(before);
    });
  });
});
