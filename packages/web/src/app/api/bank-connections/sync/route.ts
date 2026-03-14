import { NextResponse } from "next/server";
import { join } from "node:path";
import {
  loadConnections,
  saveConnection,
  fetchAccounts,
  convertToRawTransactions,
  findDuplicates,
  parseLedger,
  categorize,
} from "@clawbooks/core";
import { getWorkspacePath, getLedgerPath } from "@/lib/workspace";
import { addPendingTransactions } from "@/lib/reconciliation-store";

function getConnectionsPath(): string {
  return join(getWorkspacePath(), ".clawbooks", "connections.yaml");
}

/**
 * POST /api/bank-connections/sync
 * Trigger a sync for a specific bank connection.
 *
 * Body: { connectionId: string, startDate?: string, endDate?: string }
 *
 * Returns new (non-duplicate) transactions with suggested categorizations
 * as "pending" sync transactions.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { connectionId, startDate, endDate } = body;

    if (!connectionId) {
      return NextResponse.json(
        { error: "Missing required field: connectionId" },
        { status: 400 },
      );
    }

    // Load the connection
    const connections = await loadConnections(getConnectionsPath());
    const connection = connections.find((c) => c.id === connectionId);
    if (!connection) {
      return NextResponse.json(
        { error: `Connection not found: ${connectionId}` },
        { status: 404 },
      );
    }

    if (!connection.accessUrl) {
      return NextResponse.json(
        { error: "Connection has no access URL" },
        { status: 400 },
      );
    }

    // Fetch transactions from SimpleFIN
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const accountSet = await fetchAccounts(connection.accessUrl, start, end);

    if (accountSet.errors.length > 0) {
      // Update connection status to error
      connection.status = "error";
      await saveConnection(getConnectionsPath(), connection);

      return NextResponse.json(
        { error: `SimpleFIN errors: ${accountSet.errors.join(", ")}` },
        { status: 502 },
      );
    }

    // Convert all account transactions to RawTransactions
    const rawTransactions = accountSet.accounts.flatMap((sfAccount) =>
      convertToRawTransactions(sfAccount, connection.mappedAccount),
    );

    // Load existing ledger transactions for dedup
    const ledgerPath = getLedgerPath();
    let existingTransactions: import("@clawbooks/core").Transaction[] = [];
    try {
      const ledger = await parseLedger(ledgerPath);
      existingTransactions = ledger.transactions;
    } catch {
      // Ledger might not exist yet — that's OK, no dedup needed
    }

    // Dedup against existing
    const { unique, duplicates } = findDuplicates(rawTransactions, existingTransactions);

    // Gather account names from the ledger for categorization
    let accountNames: string[] = [];
    try {
      const ledger = await parseLedger(ledgerPath);
      accountNames = ledger.accounts;
    } catch {
      // No accounts available
    }

    let categorized = unique.map((txn) => ({
      ...txn,
      account: "Expenses:Uncategorized",
      confidence: 0,
    }));

    if (accountNames.length > 0 && unique.length > 0) {
      try {
        categorized = await categorize(unique, accountNames);
      } catch {
        // Categorization failed (e.g., no API key) — keep defaults
      }
    }

    // Build sync transaction results
    const syncTransactions = categorized.map((txn, i) => ({
      id: `sync_${connectionId}_${Date.now().toString(36)}_${i}`,
      connectionId,
      date: txn.date,
      description: txn.description,
      amount: txn.amount,
      currency: txn.currency ?? "USD",
      status: "pending" as const,
      suggestedAccount: txn.account,
      confidence: txn.confidence,
      sourceAccount: connection.mappedAccount,
    }));

    // Add to reconciliation store so they appear on the board
    addPendingTransactions(syncTransactions);

    // Update connection last sync
    connection.lastSync = new Date().toISOString();
    connection.status = "active";
    await saveConnection(getConnectionsPath(), connection);

    return NextResponse.json({
      transactions: syncTransactions,
      stats: {
        fetched: rawTransactions.length,
        unique: unique.length,
        duplicates: duplicates.length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 },
    );
  }
}
