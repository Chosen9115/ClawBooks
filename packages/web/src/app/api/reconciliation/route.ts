import { NextResponse } from "next/server";
import {
  formatTransaction,
  appendToLedger,
  validate,
} from "@clawbooks/core";
import type { Transaction } from "@clawbooks/core";
import { getLedgerPath } from "@/lib/workspace";
import {
  getPendingTransactions,
  getPendingTransaction,
  type PendingSyncTransaction,
} from "@/lib/reconciliation-store";

/**
 * GET /api/reconciliation
 * Returns all pending sync transactions grouped by status.
 */
export async function GET() {
  try {
    const all = getPendingTransactions();

    const grouped = {
      pending: all.filter((t) => t.status === "pending"),
      review: all.filter((t) => t.status === "review"),
      imported: all.filter((t) => t.status === "imported"),
      skipped: all.filter((t) => t.status === "skipped"),
    };

    return NextResponse.json(grouped);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load reconciliation data" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/reconciliation
 * Update sync transaction(s) status. When marking as "imported", writes
 * the transaction(s) to the ledger.
 *
 * Body: { ids: string[], status: "pending" | "review" | "imported" | "skipped", suggestedAccount?: string }
 *   OR  { id: string, status: ..., suggestedAccount?: string }
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Normalize to array
    const ids: string[] = body.ids ?? (body.id ? [body.id] : []);
    const newStatus: PendingSyncTransaction["status"] = body.status;
    const suggestedAccount: string | undefined = body.suggestedAccount;

    if (ids.length === 0 || !newStatus) {
      return NextResponse.json(
        { error: "Missing required fields: id(s) and status" },
        { status: 400 },
      );
    }

    const validStatuses = ["pending", "review", "imported", "skipped"];
    if (!validStatuses.includes(newStatus)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
        { status: 400 },
      );
    }

    const updated: PendingSyncTransaction[] = [];
    const errors: string[] = [];

    for (const id of ids) {
      const txn = getPendingTransaction(id);
      if (!txn) {
        errors.push(`Transaction not found: ${id}`);
        continue;
      }

      // Update account if provided
      if (suggestedAccount) {
        txn.suggestedAccount = suggestedAccount;
      }

      // If importing, write to ledger
      if (newStatus === "imported" && txn.status !== "imported") {
        const beancountTxn: Transaction = {
          date: txn.date,
          flag: "*",
          narration: txn.description,
          tags: ["bank-sync"],
          postings: [
            {
              account: txn.sourceAccount,
              amount: txn.amount,
              currency: txn.currency,
            },
            {
              account: txn.suggestedAccount,
            },
          ],
        };

        const formatted = formatTransaction(beancountTxn);
        const ledgerPath = getLedgerPath();
        await appendToLedger(ledgerPath, formatted);

        // Validate — if it fails, we still mark as imported but warn
        try {
          const result = await validate(ledgerPath);
          if (!result.valid) {
            errors.push(
              `Transaction ${id} imported but validation warnings: ${result.errors.map((e) => e.message).join("; ")}`,
            );
          }
        } catch {
          // Validation binary might not be available
        }
      }

      txn.status = newStatus;
      updated.push(txn);
    }

    return NextResponse.json({
      updated,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update reconciliation" },
      { status: 500 },
    );
  }
}
