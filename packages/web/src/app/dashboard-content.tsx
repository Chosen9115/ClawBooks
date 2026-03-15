"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AmountCell } from "@/components/accounting/amount-cell";
import { FlagBadge } from "@/components/accounting/flag-badge";
import { SummaryCard } from "@/components/ui/summary-card";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { formatCurrency } from "@/lib/format";
import { Upload, PenLine, Settings } from "lucide-react";

interface Summary {
  netWorth: number;
  assets: number;
  liabilities: number;
  income: number;
  expenses: number;
  transactionCount: number;
  accountCount: number;
}

interface Transaction {
  date: string;
  flag?: string;
  payee?: string;
  narration: string;
  postings: Array<{ account: string; amount?: number; currency?: string }>;
}

export function DashboardContent() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/summary").then((r) => r.json()),
      fetch("/api/transactions?limit=5").then((r) => r.json()),
    ])
      .then(([summaryData, txnData]) => {
        if (summaryData.error) {
          setError(summaryData.error);
        } else {
          setSummary(summaryData);
          setTransactions(txnData.transactions ?? []);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading your books..." />;

  if (error) {
    return (
      <div className="space-y-6">
        <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
          <p className="text-sm text-danger">{error}</p>
          <p className="mt-2 text-xs text-text-muted">
            Set CLAWBOOKS_WORKSPACE environment variable to your beancount
            workspace directory, then restart the dev server.
          </p>
        </div>
        <QuickActions />
      </div>
    );
  }

  return (
    <div>
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Net Worth"
          value={formatCurrency(summary?.netWorth ?? 0)}
          subtitle={`${summary?.accountCount ?? 0} accounts`}
          accent="accent"
        />
        <SummaryCard
          title="Income"
          value={formatCurrency(summary?.income ?? 0)}
          subtitle="Total income"
          accent="success"
        />
        <SummaryCard
          title="Expenses"
          value={formatCurrency(summary?.expenses ?? 0)}
          subtitle="Total expenses"
          accent="warning"
        />
        <SummaryCard
          title="Transactions"
          value={String(summary?.transactionCount ?? 0)}
          subtitle="Total entries"
          accent="info"
        />
      </div>

      {/* Recent Transactions */}
      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-text-secondary">
            Recent transactions
          </h2>
          <Link
            href="/transactions"
            className="text-xs text-accent hover:text-accent-hover"
          >
            View all
          </Link>
        </div>
        {transactions.length === 0 ? (
          <EmptyState
            icon="transactions"
            title="No transactions yet"
            description="Import a CSV or connect your bank to get started."
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary w-8" />
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                    Payee
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                    Description
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((txn, i) => {
                  // Show amount from cash-flow perspective (bank account's view)
                  const bankPosting = txn.postings.find(
                    (p) => p.account.startsWith("Assets:") || p.account.startsWith("Liabilities:"),
                  );
                  const categoryPosting = txn.postings.find(
                    (p) => p.account.startsWith("Expenses:") || p.account.startsWith("Income:"),
                  );
                  const displayAmount = bankPosting?.amount
                    ?? (categoryPosting?.amount !== undefined ? -categoryPosting.amount : undefined);
                  const displayCurrency = bankPosting?.currency ?? categoryPosting?.currency;
                  return (
                    <tr
                      key={i}
                      className="border-b border-border transition-colors hover:bg-surface-hover"
                    >
                      <td className="px-4 py-3 font-mono text-sm text-text-secondary">
                        {txn.date}
                      </td>
                      <td className="px-4 py-3">
                        <FlagBadge flag={txn.flag} />
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-text">
                        {txn.payee ?? "\u2014"}
                      </td>
                      <td className="px-4 py-3 text-sm text-text">
                        {txn.narration}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell
                          amount={displayAmount}
                          currency={displayCurrency}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-8">
        <QuickActions />
      </div>
    </div>
  );
}

function QuickActions() {
  return (
    <>
      <h2 className="mb-4 text-sm font-medium text-text-secondary">
        Quick actions
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href="/bank-connections"
          className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-hover hover:bg-surface-hover"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent/10 text-accent transition-colors group-hover:bg-accent/20">
            <Upload className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-text">Import Data</p>
            <p className="text-xs text-text-muted">CSV or bank sync</p>
          </div>
        </Link>
        <Link
          href="/transactions"
          className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-hover hover:bg-surface-hover"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-success/10 text-success transition-colors group-hover:bg-success/20">
            <PenLine className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-text">Add Transaction</p>
            <p className="text-xs text-text-muted">Record a manual entry</p>
          </div>
        </Link>
        <Link
          href="/settings"
          className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-hover hover:bg-surface-hover"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-info/10 text-info transition-colors group-hover:bg-info/20">
            <Settings className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-text">Get Started</p>
            <p className="text-xs text-text-muted">Configure your workspace</p>
          </div>
        </Link>
      </div>
    </>
  );
}
