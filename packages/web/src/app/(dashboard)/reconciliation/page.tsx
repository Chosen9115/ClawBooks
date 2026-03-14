"use client";

import { useCallback, useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";

interface SyncTransaction {
  id: string;
  connectionId: string;
  date: string;
  description: string;
  amount: number;
  currency: string;
  status: "pending" | "review" | "imported" | "skipped";
  suggestedAccount: string;
  confidence: number;
  sourceAccount?: string;
}

type Column = "pending" | "review" | "imported";

const COLUMN_CONFIG: { key: Column; label: string; color: string }[] = [
  { key: "pending", label: "Unmatched", color: "border-warning/40" },
  { key: "review", label: "Review", color: "border-info/40" },
  { key: "imported", label: "Imported", color: "border-success/40" },
];

export default function ReconciliationPage() {
  const [transactions, setTransactions] = useState<Record<string, SyncTransaction[]>>({
    pending: [],
    review: [],
    imported: [],
    skipped: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTxn, setSelectedTxn] = useState<SyncTransaction | null>(null);
  const [editAccount, setEditAccount] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importingBatch, setImportingBatch] = useState(false);

  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/reconciliation");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTransactions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const updateStatus = async (
    ids: string[],
    status: SyncTransaction["status"],
    suggestedAccount?: string,
  ) => {
    try {
      const res = await fetch("/api/reconciliation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, status, suggestedAccount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await fetchTransactions();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    }
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, txnId: string) => {
    e.dataTransfer.setData("text/plain", txnId);
    e.dataTransfer.effectAllowed = "move";
    setDraggedId(txnId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = async (e: React.DragEvent, targetColumn: Column) => {
    e.preventDefault();
    const txnId = e.dataTransfer.getData("text/plain");
    setDraggedId(null);

    if (!txnId) return;

    // Find the transaction to check its current status
    const allTxns = [
      ...transactions.pending,
      ...transactions.review,
      ...transactions.imported,
      ...(transactions.skipped ?? []),
    ];
    const txn = allTxns.find((t) => t.id === txnId);
    if (!txn || txn.status === targetColumn) return;

    await updateStatus([txnId], targetColumn);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  // Card detail panel
  const openDetail = (txn: SyncTransaction) => {
    setSelectedTxn(txn);
    setEditAccount(txn.suggestedAccount);
  };

  const saveDetail = async () => {
    if (!selectedTxn) return;
    await updateStatus([selectedTxn.id], selectedTxn.status, editAccount);
    setSelectedTxn(null);
  };

  // Checkbox selection for batch import
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBatchImport = async () => {
    if (selectedIds.size === 0) return;
    setImportingBatch(true);
    try {
      await updateStatus(Array.from(selectedIds), "imported");
      setSelectedIds(new Set());
    } finally {
      setImportingBatch(false);
    }
  };

  const formatAmount = (amount: number, currency: string) => {
    const formatted = Math.abs(amount).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const sign = amount < 0 ? "-" : "+";
    return `${sign}${formatted} ${currency}`;
  };

  const confidenceBadge = (confidence: number) => {
    if (confidence >= 0.8) return "bg-badge-green text-badge-green-text";
    if (confidence >= 0.5) return "bg-badge-yellow text-badge-yellow-text";
    return "bg-badge-red text-badge-red-text";
  };

  const totalCount =
    transactions.pending.length +
    transactions.review.length +
    transactions.imported.length;

  return (
    <>
      <TopBar title="Reconciliation" />
      <main className="flex-1 overflow-auto p-6">
        {/* Error banner */}
        {error && (
          <div className="mb-4 rounded-lg border border-danger/30 bg-danger/10 p-4 text-danger">
            <div className="flex items-center justify-between">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="text-danger hover:text-danger/80">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Reconciliation Board</h2>
            <p className="text-sm text-text-secondary">
              Drag transactions between columns to categorize and import.
              {totalCount > 0 && ` ${totalCount} transactions total.`}
            </p>
          </div>
          {selectedIds.size > 0 && (
            <button
              onClick={handleBatchImport}
              disabled={importingBatch}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors disabled:opacity-50"
            >
              {importingBatch
                ? "Importing..."
                : `Import Selected (${selectedIds.size})`}
            </button>
          )}
        </div>

        {loading && (
          <LoadingState message="Loading transactions..." />
        )}

        {!loading && totalCount === 0 && (
          <EmptyState
            icon="transactions"
            title="No pending transactions"
            description="Sync a bank connection first to see transactions here."
          />
        )}

        {/* Kanban board */}
        {!loading && totalCount > 0 && (
          <div className="grid grid-cols-3 gap-4" style={{ minHeight: "60vh" }}>
            {COLUMN_CONFIG.map((col) => (
              <div
                key={col.key}
                className={`rounded-lg border-t-2 ${col.color} border border-border bg-surface/50 p-3`}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, col.key)}
              >
                {/* Column header */}
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-text-primary">{col.label}</h3>
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs text-text-secondary">
                    {(transactions[col.key] ?? []).length}
                  </span>
                </div>

                {/* Cards */}
                <div className="space-y-2">
                  {(transactions[col.key] ?? []).map((txn) => (
                    <div
                      key={txn.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, txn.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => openDetail(txn)}
                      className={`cursor-grab rounded-lg border bg-surface p-3 transition-all hover:border-accent/50 active:cursor-grabbing ${
                        draggedId === txn.id
                          ? "opacity-50 border-accent"
                          : "border-border"
                      }`}
                    >
                      {/* Checkbox for batch selection (only on pending/review) */}
                      {(col.key === "pending" || col.key === "review") && (
                        <div className="mb-2 flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(txn.id)}
                            onChange={(e) => {
                              e.stopPropagation();
                              toggleSelection(txn.id);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="h-3.5 w-3.5 rounded border-border bg-background accent-accent"
                          />
                          <span className="text-[10px] text-text-tertiary">select</span>
                        </div>
                      )}

                      {/* Date and amount */}
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs text-text-tertiary">{txn.date}</span>
                        <span
                          className={`text-sm font-mono font-medium ${
                            txn.amount < 0 ? "text-danger" : "text-success"
                          }`}
                        >
                          {formatAmount(txn.amount, txn.currency)}
                        </span>
                      </div>

                      {/* Description */}
                      <p className="mb-2 text-sm text-text-primary line-clamp-2">
                        {txn.description}
                      </p>

                      {/* Suggested account + confidence */}
                      <div className="flex items-center justify-between">
                        <span className="truncate text-xs text-text-secondary max-w-[60%]">
                          {txn.suggestedAccount}
                        </span>
                        {txn.confidence > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${confidenceBadge(txn.confidence)}`}
                          >
                            {Math.round(txn.confidence * 100)}%
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Detail panel (modal) */}
        {selectedTxn && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text-primary">Transaction Detail</h3>
                <button
                  onClick={() => setSelectedTxn(null)}
                  className="text-text-secondary hover:text-text-primary"
                >
                  Close
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-text-tertiary">Date</label>
                  <p className="text-sm text-text-primary">{selectedTxn.date}</p>
                </div>
                <div>
                  <label className="text-xs text-text-tertiary">Description</label>
                  <p className="text-sm text-text-primary">{selectedTxn.description}</p>
                </div>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="text-xs text-text-tertiary">Amount</label>
                    <p
                      className={`text-sm font-mono font-medium ${
                        selectedTxn.amount < 0 ? "text-danger" : "text-success"
                      }`}
                    >
                      {formatAmount(selectedTxn.amount, selectedTxn.currency)}
                    </p>
                  </div>
                  <div className="flex-1">
                    <label className="text-xs text-text-tertiary">Confidence</label>
                    <p className="text-sm text-text-primary">
                      {selectedTxn.confidence > 0
                        ? `${Math.round(selectedTxn.confidence * 100)}%`
                        : "N/A"}
                    </p>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-text-tertiary">
                    Categorization Account
                  </label>
                  <input
                    type="text"
                    value={editAccount}
                    onChange={(e) => setEditAccount(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  />
                </div>
                <div>
                  <label className="text-xs text-text-tertiary">Status</label>
                  <p className="text-sm text-text-primary capitalize">{selectedTxn.status}</p>
                </div>
              </div>

              <div className="mt-6 flex justify-between">
                <button
                  onClick={async () => {
                    await updateStatus([selectedTxn.id], "skipped");
                    setSelectedTxn(null);
                  }}
                  className="rounded-lg bg-danger/10 px-4 py-2 text-sm font-medium text-danger hover:bg-danger/20 transition-colors"
                >
                  Skip
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={saveDetail}
                    className="rounded-lg bg-surface px-4 py-2 text-sm font-medium text-text-primary border border-border hover:bg-background transition-colors"
                  >
                    Save
                  </button>
                  <button
                    onClick={async () => {
                      await updateStatus([selectedTxn.id], "imported", editAccount);
                      setSelectedTxn(null);
                    }}
                    className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors"
                  >
                    Import
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
