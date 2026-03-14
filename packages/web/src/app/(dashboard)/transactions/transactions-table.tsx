"use client";

import React, { useEffect, useState } from "react";
import { FlagBadge } from "@/components/accounting/flag-badge";
import { AmountCell } from "@/components/accounting/amount-cell";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";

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
  postings: Posting[];
}

export function TransactionsTable() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  useEffect(() => {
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

  if (transactions.length === 0) {
    return (
      <div>
        <div className="mb-4 text-sm text-text-secondary">
          {transactions.length} transactions
        </div>
        <EmptyState
          icon="transactions"
          title="No transactions found"
          description="Import a CSV or connect your bank to add transactions."
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 text-sm text-text-secondary">
        {transactions.length} transactions
      </div>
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
              const positivePosting = txn.postings.find(
                (p) => p.amount !== undefined && p.amount > 0
              ) ?? txn.postings.find((p) => p.amount !== undefined);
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
                        amount={positivePosting?.amount}
                        currency={positivePosting?.currency}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-text-secondary">
                      {txn.postings[0]?.account ?? "\u2014"}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="border-b border-border bg-surface">
                      <td colSpan={7} className="px-8 py-3">
                        <div className="space-y-1">
                          {txn.postings.map((p, pi) => (
                            <div
                              key={pi}
                              className="flex items-center justify-between text-sm"
                            >
                              <span className="font-mono text-text-secondary">
                                {p.account}
                              </span>
                              <AmountCell
                                amount={p.amount}
                                currency={p.currency}
                              />
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
