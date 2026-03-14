"use client";

import { useEffect, useState } from "react";
import { AmountCell } from "@/components/accounting/amount-cell";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency } from "@/lib/format";

interface AccountTreeNode {
  name: string;
  fullPath: string;
  children: Record<string, AccountTreeNode>;
}

interface AccountTree {
  roots: Record<string, AccountTreeNode>;
}

interface Summary {
  netWorth: number;
  assets: number;
  liabilities: number;
  income: number;
  expenses: number;
}

const TYPE_COLORS: Record<string, string> = {
  Assets: "text-success",
  Liabilities: "text-danger",
  Equity: "text-badge-purple-text",
  Income: "text-info",
  Expenses: "text-warning",
};

const TYPE_BG: Record<string, string> = {
  Assets: "border-success/30",
  Liabilities: "border-danger/30",
  Equity: "border-badge-purple-text/30",
  Income: "border-info/30",
  Expenses: "border-warning/30",
};

function TreeNode({
  node,
  depth = 0,
  selectedAccount,
  onSelect,
}: {
  node: AccountTreeNode;
  depth?: number;
  selectedAccount: string | null;
  onSelect: (account: string) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const childKeys = Object.keys(node.children);
  const hasChildren = childKeys.length > 0;

  const rootType = node.fullPath.split(":")[0];
  const colorClass =
    depth === 0 ? (TYPE_COLORS[rootType] ?? "text-text") : "text-text";
  const isSelected = selectedAccount === node.fullPath;

  return (
    <div>
      <div
        className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors ${
          isSelected
            ? "bg-accent/10 border-l-2 border-accent"
            : "hover:bg-surface-hover"
        }`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => {
          onSelect(node.fullPath);
          if (hasChildren) setExpanded(!expanded);
        }}
      >
        {hasChildren ? (
          <span className="w-4 text-center text-xs text-text-muted">
            {expanded ? "\u25BC" : "\u25B6"}
          </span>
        ) : (
          <span className="w-4" />
        )}
        <span
          className={`text-sm ${colorClass} ${depth === 0 ? "font-semibold" : ""}`}
        >
          {node.name}
        </span>
      </div>
      {expanded &&
        childKeys.map((key) => (
          <TreeNode
            key={key}
            node={node.children[key]}
            depth={depth + 1}
            selectedAccount={selectedAccount}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
}

export function AccountsView() {
  const [tree, setTree] = useState<AccountTree | null>(null);
  const [accounts, setAccounts] = useState<string[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/summary").then((r) => r.json()),
    ])
      .then(([accountData, summaryData]) => {
        if (accountData.error) {
          setError(accountData.error);
        } else {
          setTree(accountData.tree);
          setAccounts(accountData.accounts ?? []);
        }
        if (!summaryData.error) {
          setSummary(summaryData);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState message="Loading accounts..." />;
  }

  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
        <p className="text-sm text-danger">{error}</p>
      </div>
    );
  }

  if (!tree) {
    return (
      <EmptyState
        title="No accounts found"
        description="Create your first beancount file to get started."
      />
    );
  }

  const selectedType = selectedAccount?.split(":")[0] ?? null;

  return (
    <div>
      {/* Summary cards */}
      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {(
            [
              { label: "Assets", value: summary.assets, type: "Assets" },
              {
                label: "Liabilities",
                value: -summary.liabilities,
                type: "Liabilities",
              },
              { label: "Income", value: summary.income, type: "Income" },
              { label: "Expenses", value: summary.expenses, type: "Expenses" },
              { label: "Net Worth", value: summary.netWorth, type: "Assets" },
            ] as const
          ).map(({ label, value, type }) => (
            <div
              key={label}
              className={`rounded-lg border border-l-4 bg-surface p-4 ${TYPE_BG[type] ?? "border-border"}`}
            >
              <p className="text-xs text-text-secondary">{label}</p>
              <p className="mt-1 text-lg font-bold text-text">
                {formatCurrency(value)}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Account Tree */}
        <div className="lg:col-span-2">
          <div className="rounded-lg border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-medium text-text-secondary">
              Chart of Accounts ({accounts.length})
            </h3>
            <div className="space-y-0.5">
              {Object.keys(tree.roots).map((key) => (
                <TreeNode
                  key={key}
                  node={tree.roots[key]}
                  selectedAccount={selectedAccount}
                  onSelect={setSelectedAccount}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Detail sidebar */}
        <div className="space-y-4">
          {selectedAccount ? (
            <div className="rounded-lg border border-border bg-surface p-4">
              <h3 className="mb-1 text-sm font-medium text-text-secondary">
                Account Details
              </h3>
              <p className="mb-3 break-all font-mono text-sm text-text">
                {selectedAccount}
              </p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Type</span>
                  <span
                    className={`font-medium ${TYPE_COLORS[selectedType ?? ""] ?? "text-text"}`}
                  >
                    {selectedType}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Depth</span>
                  <span className="text-text">
                    {selectedAccount.split(":").length}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-surface p-4">
              <p className="text-sm text-text-muted">
                Select an account to view details
              </p>
            </div>
          )}

          <div className="rounded-lg border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-medium text-text-secondary">
              Account Types
            </h3>
            {["Assets", "Liabilities", "Equity", "Income", "Expenses"].map(
              (type) => {
                const count = accounts.filter((a) =>
                  a.startsWith(type + ":")
                ).length;
                return (
                  <div key={type} className="flex justify-between py-1 text-sm">
                    <span className={TYPE_COLORS[type] ?? "text-text"}>
                      {type}
                    </span>
                    <span className="text-text-muted">{count}</span>
                  </div>
                );
              }
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
