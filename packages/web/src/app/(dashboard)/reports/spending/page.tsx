"use client";

import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { AmountCell } from "@/components/accounting/amount-cell";
import { LoadingState } from "@/components/ui/loading-state";
import { SummaryCard } from "@/components/ui/summary-card";
import { formatCurrency } from "@/lib/format";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

interface Transaction {
  date: string;
  postings: Array<{ account: string; amount?: number; currency?: string }>;
}

interface CategoryData {
  name: string;
  value: number;
  percentage: number;
}

const COLORS = [
  "var(--color-accent)",
  "var(--color-success)",
  "var(--color-warning)",
  "var(--color-danger)",
  "#3b82f6",
  "#c084fc",
  "#f87171",
  "#fbbf24",
  "#60a5fa",
  "#4ade80",
  "#818cf8",
  "#fb923c",
];

function computeSpendingByCategory(
  transactions: Transaction[]
): CategoryData[] {
  const categories: Record<string, number> = {};

  for (const txn of transactions) {
    for (const p of txn.postings) {
      if (p.amount === undefined) continue;
      if (!p.account.startsWith("Expenses:")) continue;

      // Get the second-level category (e.g., "Expenses:Food" -> "Food")
      const parts = p.account.split(":");
      const category = parts.length >= 2 ? parts[1] : "Other";
      categories[category] = (categories[category] ?? 0) + Math.abs(p.amount);
    }
  }

  const total = Object.values(categories).reduce((s, v) => s + v, 0);

  return Object.entries(categories)
    .map(([name, value]) => ({
      name,
      value: Math.round(value * 100) / 100,
      percentage: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

export default function SpendingPage() {
  const [data, setData] = useState<CategoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/transactions?limit=10000")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(computeSpendingByCategory(res.transactions ?? []));
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const totalSpending = data.reduce((s, d) => s + d.value, 0);

  return (
    <>
      <TopBar title="Spending Analysis" />
      <main className="flex-1 overflow-auto p-6">
        {loading ? (
          <LoadingState />
        ) : error ? (
          <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
            <p className="text-sm text-danger">{error}</p>
          </div>
        ) : data.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface p-8 text-center text-text-secondary">
            No expense data found.
          </div>
        ) : (
          <div className="space-y-6">
            {/* Total spending card */}
            <SummaryCard
              title="Total Spending"
              value={formatCurrency(totalSpending, "USD", { compact: true })}
              subtitle={`Across ${data.length} categories`}
              accent="warning"
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Donut chart */}
              <div className="rounded-lg border border-border bg-surface p-6">
                <h3 className="mb-4 text-sm font-medium text-text-secondary">
                  Spending by Category
                </h3>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={120}
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                      >
                        {data.map((_, index) => (
                          <Cell
                            key={index}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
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
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category table */}
              <div className="rounded-lg border border-border bg-surface">
                <div className="p-4">
                  <h3 className="text-sm font-medium text-text-secondary">
                    Category Breakdown
                  </h3>
                </div>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">
                        Category
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                        Amount
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                        %
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((cat, i) => (
                      <tr
                        key={cat.name}
                        className="border-b border-border hover:bg-surface-hover"
                      >
                        <td className="px-4 py-3 text-sm">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-3 w-3 rounded-full"
                              style={{
                                backgroundColor: COLORS[i % COLORS.length],
                              }}
                            />
                            <span className="text-text">{cat.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <AmountCell amount={-cat.value} currency="USD" />
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-text-secondary">
                          {cat.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
