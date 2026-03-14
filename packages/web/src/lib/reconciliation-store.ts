/**
 * In-memory store for sync transactions pending reconciliation.
 * In production this would be persisted, but for the MVP we keep it
 * in memory and populate it from the sync endpoint.
 */

export interface PendingSyncTransaction {
  id: string;
  connectionId: string;
  date: string;
  description: string;
  amount: number;
  currency: string;
  status: "pending" | "review" | "imported" | "skipped";
  suggestedAccount: string;
  confidence: number;
  sourceAccount: string;
}

// Module-level store (persists across requests in the same server process)
const pendingStore: Map<string, PendingSyncTransaction> = new Map();

export function addPendingTransactions(txns: PendingSyncTransaction[]): void {
  for (const txn of txns) {
    pendingStore.set(txn.id, txn);
  }
}

export function getPendingTransactions(): PendingSyncTransaction[] {
  return Array.from(pendingStore.values());
}

export function getPendingTransaction(id: string): PendingSyncTransaction | undefined {
  return pendingStore.get(id);
}

export function updatePendingTransaction(txn: PendingSyncTransaction): void {
  pendingStore.set(txn.id, txn);
}
