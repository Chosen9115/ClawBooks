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

interface MonthlyFlow {
  month: string;
  inflows: number;
  outflows: number;
  net: number;
}

function computeMonthlyCashFlow(transactions: Transaction[]): MonthlyFlow[] {
  const monthly: Record<string, { inflows: number; outflows: number }> = {};

  for (const txn of transactions) {
    const monthKey = txn.date.slice(0, 7);
    if (!monthly[monthKey]) {
      monthly[monthKey] = { inflows: 0, outflows: 0 };
    }

    for (const p of txn.postings) {
      if (p.amount === undefined) continue;
      // Cash inflows: income postings (negative amounts on Income accounts = inflow)
      if (p.account.startsWith("Income:")) {
        monthly[monthKey].inflows += Math.abs(p.amount);
      } else if (p.account.startsWith("Expenses:")) {
        monthly[monthKey].outflows += Math.abs(p.amount);
      }
    }
  }

  return Object.entries(monthly)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, data]) => ({
      month: new Date(month + "-01").toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      }),
      inflows: Math.round(data.inflows * 100) / 100,
      outflows: Math.round(-data.outflows * 100) / 100,
      net: Math.round((data.inflows - data.outflows) * 100) / 100,
    }));
}

export default function CashFlowPage() {
  const [data, setData] = useState<MonthlyFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/transactions?limit=10000")
      .then((r) => r.json())
      .then((res) => {
        if (res.error) {
          setError(res.error);
        } else {
          setData(computeMonthlyCashFlow(res.transactions ?? []));
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const totalInflows = data.reduce((s, d) => s + d.inflows, 0);
  const totalOutflows = data.reduce((s, d) => s + Math.abs(d.outflows), 0);
  const totalNet = totalInflows - totalOutflows;

  return (
    <>
      <TopBar title="Cash Flow" />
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <SummaryCard
                title="Total Inflows"
                value={formatCurrency(totalInflows, "USD", { compact: true })}
                accent="success"
              />
              <SummaryCard
                title="Total Outflows"
                value={formatCurrency(totalOutflows, "USD", { compact: true })}
                accent="danger"
              />
              <SummaryCard
                title="Net Cash Flow"
                value={formatCurrency(totalNet, "USD", { compact: true })}
                accent={totalNet >= 0 ? "accent" : "danger"}
              />
            </div>

            {/* Cash Flow chart */}
            <div className="rounded-lg border border-border bg-surface p-6">
              <h3 className="mb-4 text-sm font-medium text-text-secondary">
                Monthly Cash Inflows vs Outflows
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
                      tickFormatter={(v) =>
                        `${v < 0 ? "-" : ""}$${Math.abs(v / 1000).toFixed(0)}k`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "8px",
                        color: "var(--color-text)",
                      }}
                      formatter={(value: number, name: string) => [
                        formatCurrency(Math.abs(value), "USD", { compact: true }),
                        name,
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ color: "var(--color-text-secondary)", fontSize: 12 }}
                    />
                    <Bar
                      dataKey="inflows"
                      name="Inflows"
                      fill="var(--color-success)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="outflows"
                      name="Outflows"
                      fill="var(--color-danger)"
                      radius={[0, 0, 4, 4]}
                    />
                    <Line
                      dataKey="net"
                      name="Net Cash Flow"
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
                      Inflows
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">
                      Outflows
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
                        <AmountCell amount={row.inflows} currency="USD" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AmountCell amount={row.outflows} currency="USD" />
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
