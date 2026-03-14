"use client";

import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { AmountCell } from "@/components/accounting/amount-cell";
import { LoadingState } from "@/components/ui/loading-state";
import { SummaryCard } from "@/components/ui/summary-card";
import { formatCurrency } from "@/lib/format";
import {
  ComposedChart,
  Bar,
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

interface MonthlyData {
  month: string;
  income: number;
  expenses: number;
  net: number;
}

function computeMonthlyPnl(
  transactions: Transaction[],
  year: number
): MonthlyData[] {
  const monthly: Record<string, { income: number; expenses: number }> = {};

  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    monthly[key] = { income: 0, expenses: 0 };
  }

  for (const txn of transactions) {
    if (!txn.date.startsWith(String(year))) continue;
    const monthKey = txn.date.slice(0, 7);
    if (!monthly[monthKey]) continue;

    for (const p of txn.postings) {
      if (p.amount === undefined) continue;
      if (p.account.startsWith("Income:")) {
        monthly[monthKey].income += Math.abs(p.amount);
      } else if (p.account.startsWith("Expenses:")) {
        monthly[monthKey].expenses += p.amount;
      }
    }
  }

  return Object.entries(monthly)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, data]) => ({
      month: new Date(month + "-01").toLocaleDateString("en-US", {
        month: "short",
      }),
      income: Math.round(data.income * 100) / 100,
      expenses: Math.round(data.expenses * 100) / 100,
      net: Math.round((data.income - data.expenses) * 100) / 100,
    }));
}

export default function PnlPage() {
  const [data, setData] = useState<MonthlyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  useEffect(() => {
    setLoading(true);
    fetch("/api/transactions?limit=10000")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) {
          setError(res.error);
        } else {
          const monthly = computeMonthlyPnl(res.transactions ?? [], year);
          setData(monthly);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [year]);

  const totalIncome = data.reduce((s, d) => s + d.income, 0);
  const totalExpenses = data.reduce((s, d) => s + d.expenses, 0);
  const totalNet = totalIncome - totalExpenses;

  return (
    <>
      <TopBar title="Profit & Loss" />
      <main className="flex-1 overflow-auto p-6">
        {loading ? (
          <LoadingState />
        ) : error ? (
          <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
            <p className="text-sm text-danger">{error}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Controls */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <label className="text-sm text-text-secondary">Year:</label>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                >
                  {Array.from({ length: 5 }, (_, i) => currentYear - i).map(
                    (y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <SummaryCard
                title="Total Income"
                value={formatCurrency(totalIncome, "USD", { compact: true })}
                accent="success"
              />
              <SummaryCard
                title="Total Expenses"
                value={formatCurrency(totalExpenses, "USD", { compact: true })}
                accent="warning"
              />
              <SummaryCard
                title="Net Income"
                value={formatCurrency(totalNet, "USD", { compact: true })}
                accent={totalNet >= 0 ? "accent" : "danger"}
              />
            </div>

            {/* Chart */}
            <div className="rounded-lg border border-border bg-surface p-6">
              <h3 className="mb-4 text-sm font-medium text-text-secondary">
                Monthly Income vs Expenses
              </h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data}>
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
                      dataKey="income"
                      name="Income"
                      fill="var(--color-success)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="expenses"
                      name="Expenses"
                      fill="var(--color-warning)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      dataKey="net"
                      name="Net Income"
                      type="monotone"
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      dot={{ fill: "var(--color-accent)", r: 4 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly breakdown table */}
            <div className="rounded-lg border border-border bg-surface">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                      Month
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                      Income
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                      Expenses
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                      Net
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row) => (
                    <tr
                      key={row.month}
                      className="border-b border-border hover:bg-surface-hover"
                    >
                      <td className="px-4 py-3 text-sm text-text">
                        {row.month}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell amount={row.income} currency="USD" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell amount={-row.expenses} currency="USD" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell amount={row.net} currency="USD" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
