import { NextResponse } from "next/server";
import {
  parseCSV,
  detectBankFormat,
  findDuplicates,
  extractTransactions,
  formatTransaction,
  formatOpenAccount,
  appendToLedger,
  validate,
  type Transaction,
} from "@clawbooks/core";
import { getWorkspacePath, getLedgerPath } from "@/lib/workspace";
import { writeFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * POST /api/import — Upload a CSV, parse it, dedup, and write to ledger.
 *
 * Step 1 (upload + preview): Send multipart form with file. Returns parsed transactions.
 * Step 2 (confirm):          Send JSON { action: "confirm", transactions: [...] } to write to ledger.
 */
export async function POST(request: Request) {
  const workspace = getWorkspacePath();
  const ledgerPath = getLedgerPath();
  const contentType = request.headers.get("content-type") ?? "";

  // ── Step 1: CSV upload → parse & preview ─────────────────────────────
  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
      }

      // Save to temp location
      const importDir = join(workspace, ".clawbooks", "imports");
      await mkdir(importDir, { recursive: true });
      const fileName = `${Date.now()}-${file.name}`;
      const filePath = join(importDir, fileName);
      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(filePath, buffer);

      // Detect bank format and parse
      const profile = await detectBankFormat(filePath);
      const rawTransactions = await parseCSV(filePath, profile ?? undefined);

      if (rawTransactions.length === 0) {
        return NextResponse.json({
          transactions: [],
          message: "No transactions found in CSV.",
        });
      }

      // Dedup against existing ledger
      let existing: Transaction[] = [];
      try {
        const ledgerContent = await readFile(ledgerPath, "utf-8");
        existing = extractTransactions(ledgerContent);
      } catch {
        // No existing ledger or parse error — skip dedup
      }

      const deduped = findDuplicates(rawTransactions, existing);

      return NextResponse.json({
        transactions: deduped.unique,
        duplicates: deduped.duplicates.length,
        total: rawTransactions.length,
        bankProfile: profile?.name ?? "auto",
        filePath,
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to parse CSV" },
        { status: 500 },
      );
    }
  }

  // ── Step 2: Confirm import → write to ledger ─────────────────────────
  try {
    const body = (await request.json()) as {
      action: string;
      transactions: Array<{
        date: string;
        description: string;
        amount: number;
        currency: string;
        account?: string;
      }>;
      targetAccount?: string;
    };

    if (body.action !== "confirm" || !body.transactions?.length) {
      return NextResponse.json(
        { error: "action must be 'confirm' with transactions array" },
        { status: 400 },
      );
    }

    const bankAccount = body.targetAccount ?? "Assets:Checking";
    const importedAt = new Date().toISOString();
    let written = 0;

    // Auto-open required accounts if they don't exist yet
    const ledgerContent = await readFile(ledgerPath, "utf-8").catch(() => "");
    const requiredAccounts = [
      bankAccount,
      "Expenses:Uncategorized",
      "Income:Uncategorized",
    ];
    const earliestDate = body.transactions
      .map((t) => t.date)
      .sort()[0] ?? new Date().toISOString().slice(0, 10);

    for (const acct of requiredAccounts) {
      if (!ledgerContent.includes(`open ${acct}`)) {
        await appendToLedger(ledgerPath, formatOpenAccount(acct, earliestDate, ["USD"]));
      }
    }

    for (const txn of body.transactions) {
      // Negative amount = money going out (expense/payment)
      // Positive amount = money coming in (income/deposit)
      const isExpense = txn.amount < 0;

      const entry = formatTransaction({
        date: txn.date,
        payee: txn.description,
        narration: isExpense ? "Payment" : "Deposit",
        metadata: {
          "imported-at": importedAt,
          "import-source": "csv",
        },
        postings: [
          {
            account: txn.account ?? (isExpense ? "Expenses:Uncategorized" : "Income:Uncategorized"),
            amount: isExpense ? Math.abs(txn.amount) : -Math.abs(txn.amount),
            currency: txn.currency,
          },
          {
            account: bankAccount,
          },
        ],
        tags: ["imported"],
        links: [],
      });
      await appendToLedger(ledgerPath, entry);
      written++;
    }

    // Validate the ledger after all writes
    const validation = await validate(ledgerPath);

    return NextResponse.json({
      success: true,
      written,
      valid: validation.valid,
      errors: validation.valid ? [] : validation.errors.slice(0, 5),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to import" },
      { status: 500 },
    );
  }
}
