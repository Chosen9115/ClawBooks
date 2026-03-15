"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { FlagBadge } from "@/components/accounting/flag-badge";
import { AmountCell } from "@/components/accounting/amount-cell";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Upload, X, FileUp, Check, AlertTriangle } from "lucide-react";

interface Posting {
  account: string;
  amount?: number;
  currency?: string;
}

interface Transaction {
  date: string;
  flag?: string;
  payee?: string;
  narration: string;
  tags?: string[];
  metadata?: Record<string, string>;
  postings: Posting[];
}

interface ImportedTransaction {
  date: string;
  description: string;
  amount: number;
  currency: string;
}

type ImportStep = "upload" | "preview" | "importing" | "done";

export function TransactionsTable() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  // Import state
  const [showImport, setShowImport] = useState(false);
  const [importStep, setImportStep] = useState<ImportStep>("upload");
  const [importError, setImportError] = useState<string | null>(null);
  const [parsedTransactions, setParsedTransactions] = useState<ImportedTransaction[]>([]);
  const [importStats, setImportStats] = useState<{
    total: number;
    duplicates: number;
    bankProfile: string;
  } | null>(null);
  const [importResult, setImportResult] = useState<{
    written: number;
    valid: boolean;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadTransactions = useCallback(() => {
    setLoading(true);
    fetch("/api/transactions?limit=500")
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setTransactions(data.transactions ?? []);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const toggleRow = (index: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  // ── Import handlers ──────────────────────────────────────────────────

  function openImport() {
    setShowImport(true);
    setImportStep("upload");
    setImportError(null);
    setParsedTransactions([]);
    setImportStats(null);
    setImportResult(null);
  }

  function closeImport() {
    setShowImport(false);
    if (importStep === "done") {
      loadTransactions();
    }
  }

  async function handleFile(file: File) {
    if (!file.name.endsWith(".csv")) {
      setImportError("Please upload a CSV file.");
      return;
    }

    setUploading(true);
    setImportError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/import", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Upload failed");
      }

      if (data.transactions.length === 0) {
        setImportError(
          data.duplicates > 0
            ? `All ${data.total} transactions are duplicates of existing entries.`
            : "No transactions found in the CSV file.",
        );
        return;
      }

      setParsedTransactions(data.transactions);
      setImportStats({
        total: data.total,
        duplicates: data.duplicates,
        bankProfile: data.bankProfile,
      });
      setImportStep("preview");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function confirmImport() {
    setImportStep("importing");
    setImportError(null);

    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          transactions: parsedTransactions,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Import failed");
      }

      setImportResult({ written: data.written, valid: data.valid });
      setImportStep("done");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
      setImportStep("preview");
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  // ── Render ───────────────────────────────────────────────────────────

  if (loading) {
    return <LoadingState message="Loading transactions..." />;
  }

  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
        <p className="text-sm text-danger">{error}</p>
        <p className="mt-2 text-xs text-text-muted">
          Make sure CLAWBOOKS_WORKSPACE is set to your beancount workspace
          directory.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm text-text-secondary">
          {transactions.length} transactions
        </span>
        <button
          onClick={openImport}
          className="flex items-center gap-2 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent/90"
        >
          <Upload className="h-4 w-4" />
          Import CSV
        </button>
      </div>

      {transactions.length === 0 ? (
        <EmptyState
          icon="transactions"
          title="No transactions found"
          description="Import a CSV or connect your bank to add transactions."
          action={{ label: "Import CSV", onClick: openImport }}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-surface">
                <th className="w-8 px-2 py-3" />
                <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                  Date
                </th>
                <th className="w-10 px-2 py-3" />
                <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                  Payee
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                  Description
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                  Amount
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                  Account
                </th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((txn, i) => {
                // Show amount from the user's cash-flow perspective:
                // Find the Assets/Liabilities posting (bank account) — its sign
                // represents actual money movement (positive = money in, negative = money out).
                // Fall back to negating the first Income/Expense posting.
                const bankPosting = txn.postings.find(
                  (p) => p.account.startsWith("Assets:") || p.account.startsWith("Liabilities:"),
                );
                const categoryPosting = txn.postings.find(
                  (p) => p.account.startsWith("Expenses:") || p.account.startsWith("Income:"),
                );
                const displayAmount = bankPosting?.amount
                  ?? (categoryPosting?.amount !== undefined ? -categoryPosting.amount : undefined);
                const displayCurrency = bankPosting?.currency ?? categoryPosting?.currency;
                const isExpanded = expandedRows.has(i);

                return (
                  <React.Fragment key={i}>
                    <tr
                      className="border-b border-border transition-colors hover:bg-surface-hover cursor-pointer"
                      onClick={() => toggleRow(i)}
                    >
                      <td className="px-2 py-3 text-center text-xs text-text-muted">
                        {isExpanded ? "\u25BC" : "\u25B6"}
                      </td>
                      <td className="px-4 py-3 font-mono text-sm text-text-secondary">
                        {txn.date}
                      </td>
                      <td className="px-2 py-3">
                        <FlagBadge flag={txn.flag} />
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-text">
                        {txn.payee ?? "\u2014"}
                      </td>
                      <td className="px-4 py-3 text-sm text-text">
                        {txn.narration}
                        {(txn.tags ?? []).length > 0 && (
                          <span className="ml-2">
                            {(txn.tags ?? []).map((t) => (
                              <span
                                key={t}
                                className="ml-1 rounded bg-badge-purple px-1.5 py-0.5 text-xs text-badge-purple-text"
                              >
                                #{t}
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell
                          amount={displayAmount}
                          currency={displayCurrency}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">
                        {categoryPosting?.account ?? txn.postings[0]?.account ?? "\u2014"}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="border-b border-border bg-surface">
                        <td colSpan={7} className="px-8 py-3">
                          {/* Postings — show cash-flow amounts */}
                          <div className="space-y-1">
                            {txn.postings.map((p, pi) => {
                              // Show user-friendly amounts:
                              // For Assets: show as-is (positive = money in)
                              // For Income/Expenses: negate (show from cash perspective)
                              const isAssetOrLiability = p.account.startsWith("Assets:") || p.account.startsWith("Liabilities:");
                              const friendlyAmount = p.amount !== undefined
                                ? (isAssetOrLiability ? p.amount : -p.amount)
                                : undefined;
                              return (
                                <div
                                  key={pi}
                                  className="flex items-center justify-between text-sm"
                                >
                                  <span className="font-mono text-text-secondary">
                                    {p.account}
                                  </span>
                                  <AmountCell
                                    amount={friendlyAmount}
                                    currency={p.currency}
                                  />
                                </div>
                              );
                            })}
                          </div>

                          {/* Audit trail */}
                          {txn.metadata && Object.keys(txn.metadata).length > 0 && (
                            <div className="mt-3 border-t border-border pt-3">
                              <p className="mb-2 text-xs font-medium text-text-muted">
                                Audit Trail
                              </p>
                              <div className="space-y-1.5">
                                {txn.metadata["imported-at"] && (
                                  <div className="flex items-start gap-2 text-xs text-text-muted">
                                    <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                                    <div>
                                      <span className="text-text-secondary">Imported</span>{" "}
                                      via {txn.metadata["import-source"] ?? "csv"} on{" "}
                                      {new Date(txn.metadata["imported-at"]).toLocaleString()}
                                      <span className="ml-1 text-text-muted">
                                        — {displayAmount !== undefined ? (
                                          <>{Math.abs(displayAmount).toFixed(2)} {displayCurrency} {(displayAmount ?? 0) >= 0 ? "received" : "paid"}</>
                                        ) : "amount pending"}
                                      </span>
                                    </div>
                                  </div>
                                )}
                                {txn.metadata["recategorized-at"] && (
                                  <div className="flex items-start gap-2 text-xs text-text-muted">
                                    <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                                    <div>
                                      <span className="text-text-secondary">Recategorized by AI agent</span>{" "}
                                      on {new Date(txn.metadata["recategorized-at"]).toLocaleString()}
                                      <br />
                                      <code className="rounded bg-background px-1 py-0.5">
                                        {txn.metadata["previous-account"]}
                                      </code>
                                      {" → "}
                                      <code className="rounded bg-background px-1 py-0.5">
                                        {categoryPosting?.account}
                                      </code>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Import Modal ─────────────────────────────────────────────── */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-lg border border-border bg-background shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-lg font-semibold text-text">Import CSV</h2>
              <button
                onClick={closeImport}
                className="text-text-muted transition-colors hover:text-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-6">
              {importStep === "upload" && (
                <div>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 transition-colors ${
                      dragging
                        ? "border-accent bg-accent/5"
                        : "border-border hover:border-text-muted"
                    }`}
                  >
                    <FileUp className={`mb-3 h-10 w-10 ${dragging ? "text-accent" : "text-text-muted"}`} />
                    <p className="text-sm font-medium text-text">
                      {uploading ? "Parsing CSV..." : "Drop your CSV file here"}
                    </p>
                    <p className="mt-1 text-xs text-text-muted">
                      or click to browse. Supports Chase, BofA, Wells Fargo, Amex, Capital One, and generic CSV.
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                  </div>

                  {importError && (
                    <div className="mt-4 flex items-start gap-2 rounded-md bg-red-500/10 px-3 py-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <p className="text-sm text-red-400">{importError}</p>
                    </div>
                  )}
                </div>
              )}

              {importStep === "preview" && (
                <div>
                  <div className="mb-4 flex items-center gap-4 text-sm">
                    <span className="text-text-secondary">
                      <strong className="text-text">{parsedTransactions.length}</strong> new transactions
                    </span>
                    {importStats && importStats.duplicates > 0 && (
                      <span className="text-text-muted">
                        {importStats.duplicates} duplicates skipped
                      </span>
                    )}
                    {importStats && (
                      <span className="rounded bg-surface px-2 py-0.5 text-xs text-text-muted">
                        {importStats.bankProfile}
                      </span>
                    )}
                  </div>

                  <div className="max-h-80 overflow-auto rounded-md border border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-surface">
                          <th className="px-3 py-2 text-left text-xs font-medium text-text-secondary">
                            Date
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-text-secondary">
                            Description
                          </th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-text-secondary">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedTransactions.map((txn, i) => (
                          <tr
                            key={i}
                            className="border-b border-border last:border-0"
                          >
                            <td className="px-3 py-2 font-mono text-text-secondary">
                              {txn.date}
                            </td>
                            <td className="px-3 py-2 text-text">
                              {txn.description}
                            </td>
                            <td className={`px-3 py-2 text-right font-mono ${
                              txn.amount < 0 ? "text-danger" : "text-success"
                            }`}>
                              {txn.amount.toFixed(2)} {txn.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {importError && (
                    <div className="mt-4 flex items-start gap-2 rounded-md bg-red-500/10 px-3 py-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <p className="text-sm text-red-400">{importError}</p>
                    </div>
                  )}
                </div>
              )}

              {importStep === "importing" && (
                <div className="flex flex-col items-center py-8">
                  <LoadingState message="Writing transactions to ledger..." />
                </div>
              )}

              {importStep === "done" && importResult && (
                <div className="flex flex-col items-center py-8 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10">
                    <Check className="h-6 w-6 text-green-400" />
                  </div>
                  <p className="text-sm font-medium text-text">
                    {importResult.written} transactions imported
                  </p>
                  {!importResult.valid && (
                    <p className="mt-2 text-xs text-yellow-400">
                      bean-check reported warnings — review your ledger.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-border px-6 py-4">
              {importStep === "preview" && (
                <>
                  <button
                    onClick={() => {
                      setImportStep("upload");
                      setParsedTransactions([]);
                      setImportError(null);
                    }}
                    className="rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:bg-surface"
                  >
                    Back
                  </button>
                  <button
                    onClick={confirmImport}
                    className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
                  >
                    <Check className="h-4 w-4" />
                    Import {parsedTransactions.length} Transactions
                  </button>
                </>
              )}
              {importStep === "done" && (
                <button
                  onClick={closeImport}
                  className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
                >
                  Done
                </button>
              )}
              {importStep === "upload" && (
                <button
                  onClick={closeImport}
                  className="rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:bg-surface"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
