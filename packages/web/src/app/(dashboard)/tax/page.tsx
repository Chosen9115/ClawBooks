"use client";

import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { AmountCell } from "@/components/accounting/amount-cell";

interface Transaction {
  date: string;
  postings: Array<{ account: string; amount?: number; currency?: string }>;
}

interface TaxAccount {
  account: string;
  type: string;
  ytdBalance: number;
}

const TAX_RELEVANT_PREFIXES = [
  "Income:",
  "Expenses:Tax",
  "Expenses:Insurance",
  "Expenses:Medical",
  "Expenses:Charity",
  "Expenses:Education",
  "Expenses:Business",
  "Expenses:Office",
  "Expenses:Professional",
];

function computeTaxAccounts(transactions: Transaction[]): TaxAccount[] {
  const currentYear = new Date().getFullYear();
  const balances: Record<string, number> = {};

  for (const txn of transactions) {
    if (!txn.date.startsWith(String(currentYear))) continue;

    for (const p of txn.postings) {
      if (p.amount === undefined) continue;
      const isRelevant = TAX_RELEVANT_PREFIXES.some((prefix) =>
        p.account.startsWith(prefix)
      );
      if (!isRelevant) continue;
      balances[p.account] = (balances[p.account] ?? 0) + p.amount;
    }
  }

  return Object.entries(balances)
    .map(([account, ytdBalance]) => {
      const type = account.startsWith("Income:") ? "Income" : "Expense";
      return {
        account,
        type,
        ytdBalance: Math.round(ytdBalance * 100) / 100,
      };
    })
    .sort((a, b) => a.account.localeCompare(b.account));
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function TaxPage() {
  const [accounts, setAccounts] = useState<TaxAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/transactions?limit=10000")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) {
          setError(res.error);
        } else {
          setAccounts(computeTaxAccounts(res.transactions ?? []));
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const totalIncome = accounts
    .filter((a) => a.type === "Income")
    .reduce((s, a) => s + Math.abs(a.ytdBalance), 0);
  const totalDeductions = accounts
    .filter((a) => a.type === "Expense")
    .reduce((s, a) => s + a.ytdBalance, 0);
  const currentYear = new Date().getFullYear();

  return (
    <>
      <TopBar title="Tax" />
      <main className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
            <p className="text-sm text-danger">{error}</p>
          </div>
        ) : (
          <div className="space-y-6">
            <p className="text-sm text-text-secondary">
              Tax-relevant accounts for {currentYear} YTD
            </p>

            {/* Summary cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-l-4 border-success/30 bg-surface p-5">
                <p className="text-sm text-text-secondary">
                  Total Income (YTD)
                </p>
                <p className="mt-1 text-2xl font-bold text-success">
                  {formatCurrency(totalIncome)}
                </p>
              </div>
              <div className="rounded-lg border border-l-4 border-warning/30 bg-surface p-5">
                <p className="text-sm text-text-secondary">
                  Tax-Related Expenses (YTD)
                </p>
                <p className="mt-1 text-2xl font-bold text-warning">
                  {formatCurrency(totalDeductions)}
                </p>
              </div>
              <div className="rounded-lg border border-l-4 border-info/30 bg-surface p-5">
                <p className="text-sm text-text-secondary">Taxable Accounts</p>
                <p className="mt-1 text-2xl font-bold text-info">
                  {accounts.length}
                </p>
              </div>
            </div>

            {/* Accounts table */}
            {accounts.length === 0 ? (
              <div className="rounded-lg border border-border bg-surface p-8 text-center text-text-secondary">
                No tax-relevant transactions found for {currentYear}.
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-surface">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-text-secondary">
                        Account
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-text-secondary">
                        Type
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium uppercase text-text-secondary">
                        YTD Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((acct) => (
                      <tr
                        key={acct.account}
                        className="border-b border-border hover:bg-surface-hover"
                      >
                        <td className="px-4 py-3 font-mono text-sm text-text">
                          {acct.account}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-xs ${
                              acct.type === "Income"
                                ? "bg-badge-green text-badge-green-text"
                                : "bg-badge-yellow text-badge-yellow-text"
                            }`}
                          >
                            {acct.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <AmountCell
                            amount={acct.ytdBalance}
                            currency="USD"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
