"use client";

import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { LoadingState } from "@/components/ui/loading-state";
import { SummaryCard } from "@/components/ui/summary-card";
import { formatCurrency } from "@/lib/format";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface Transaction {
  date: string;
  postings: Array<{ account: string; amount?: number; currency?: string }>;
}

interface MonthlyBalance {
  month: string;
  assets: number;
  liabilities: number;
  netWorth: number;
}

function computeMonthlyBalances(transactions: Transaction[]): MonthlyBalance[] {
  // Sort chronologically
  const sorted = [...transactions].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (sorted.length === 0) return [];

  // Running totals
  let assets = 0;
  let liabilities = 0;

  const monthMap: Record<string, { assets: number; liabilities: number }> = {};

  for (const txn of sorted) {
    const monthKey = txn.date.slice(0, 7);
    for (const p of txn.postings) {
      if (p.amount === undefined) continue;
      if (p.account.startsWith("Assets:")) assets += p.amount;
      else if (p.account.startsWith("Liabilities:")) liabilities += p.amount;
    }
    monthMap[monthKey] = {
      assets,
      liabilities: Math.abs(liabilities),
    };
  }

  return Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12) // last 12 months
    .map(([month, data]) => ({
      month: new Date(month + "-01").toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      }),
      assets: Math.round(data.assets * 100) / 100,
      liabilities: Math.round(data.liabilities * 100) / 100,
      netWorth: Math.round((data.assets - data.liabilities) * 100) / 100,
    }));
}

export default function BalanceSheetPage() {
  const [monthlyData, setMonthlyData] = useState<MonthlyBalance[]>([]);
  const [summary, setSummary] = useState<{
    assets: number;
    liabilities: number;
    netWorth: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/transactions?limit=10000").then((r) => r.json()),
      fetch("/api/summary").then((r) => r.json()),
    ])
      .then(([txnData, summaryData]) => {
        if (txnData.error) {
          setError(txnData.error);
        } else {
          setMonthlyData(computeMonthlyBalances(txnData.transactions ?? []));
        }
        if (!summaryData.error) {
          setSummary(summaryData);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <TopBar title="Balance Sheet" />
      <main className="flex-1 overflow-auto p-6">
        {loading ? (
          <LoadingState />
        ) : error ? (
          <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
            <p className="text-sm text-danger">{error}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary cards */}
            {summary && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <SummaryCard
                  title="Total Assets"
                  value={formatCurrency(summary.assets, "USD", { compact: true })}
                  accent="success"
                />
                <SummaryCard
                  title="Total Liabilities"
                  value={formatCurrency(summary.liabilities, "USD", { compact: true })}
                  accent="danger"
                />
                <SummaryCard
                  title="Net Worth"
                  value={formatCurrency(summary.netWorth, "USD", { compact: true })}
                  accent="accent"
                />
              </div>
            )}

            {/* Assets vs Liabilities bar chart */}
            <div className="rounded-lg border border-border bg-surface p-6">
              <h3 className="mb-4 text-sm font-medium text-text-secondary">
                Assets vs Liabilities Over Time
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--color-border)" }}
                    />
                    <YAxis
                      tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--color-border)" }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "8px",
                        color: "var(--color-text)",
                      }}
                      formatter={(value: number, name: string) => [
                        formatCurrency(value, "USD", { compact: true }),
                        name,
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ color: "var(--color-text-secondary)", fontSize: 12 }}
                    />
                    <Bar
                      dataKey="assets"
                      name="Assets"
                      fill="var(--color-success)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="liabilities"
                      name="Liabilities"
                      fill="var(--color-danger)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Net Worth line chart */}
            <div className="rounded-lg border border-border bg-surface p-6">
              <h3 className="mb-4 text-sm font-medium text-text-secondary">
                Net Worth Over Time
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--color-border)" }}
                    />
                    <YAxis
                      tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--color-border)" }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "8px",
                        color: "var(--color-text)",
                      }}
                      formatter={(value: number) => [
                        formatCurrency(value, "USD", { compact: true }),
                        "Net Worth",
                      ]}
                    />
                    <Line
                      dataKey="netWorth"
                      name="Net Worth"
                      type="monotone"
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      dot={{ fill: "var(--color-accent)", r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
