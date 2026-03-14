"use client";

import { useCallback, useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";

interface BankConnection {
  id: string;
  provider: string;
  name: string;
  mappedAccount: string;
  lastSync?: string;
  status: "active" | "error" | "pending";
}

interface DiscoveredAccount {
  id: string;
  name: string;
  org: string;
  balance: string;
  currency: string;
}

interface SyncResult {
  transactions: unknown[];
  stats: { fetched: number; unique: number; duplicates: number };
}

type WizardStep = "token" | "accounts" | "done";

export default function BankConnectionsPage() {
  const [connections, setConnections] = useState<BankConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Wizard state
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>("token");
  const [setupToken, setSetupToken] = useState("");
  const [connectionName, setConnectionName] = useState("");
  const [mappedAccount, setMappedAccount] = useState("");
  const [wizardLoading, setWizardLoading] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [discoveredAccounts, setDiscoveredAccounts] = useState<DiscoveredAccount[]>([]);

  // Sync state
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

  const fetchConnections = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/bank-connections");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setConnections(data.connections);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load connections");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConnections();
  }, [fetchConnections]);

  const handleAddConnection = async () => {
    if (!setupToken.trim() || !connectionName.trim() || !mappedAccount.trim()) {
      setWizardError("All fields are required");
      return;
    }

    setWizardLoading(true);
    setWizardError(null);

    try {
      const res = await fetch("/api/bank-connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupToken: setupToken.trim(),
          name: connectionName.trim(),
          mappedAccount: mappedAccount.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setDiscoveredAccounts(data.discoveredAccounts ?? []);
      setWizardStep("accounts");
      await fetchConnections();
    } catch (err) {
      setWizardError(err instanceof Error ? err.message : "Failed to create connection");
    } finally {
      setWizardLoading(false);
    }
  };

  const handleSync = async (connectionId: string) => {
    setSyncingId(connectionId);
    setSyncResult(null);

    try {
      const res = await fetch("/api/bank-connections/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSyncResult(data);
      await fetchConnections();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch("/api/bank-connections", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await fetchConnections();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete connection");
    }
  };

  const resetWizard = () => {
    setShowWizard(false);
    setWizardStep("token");
    setSetupToken("");
    setConnectionName("");
    setMappedAccount("");
    setWizardError(null);
    setDiscoveredAccounts([]);
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      active: "bg-badge-green text-badge-green-text",
      error: "bg-badge-red text-badge-red-text",
      pending: "bg-badge-yellow text-badge-yellow-text",
    };
    return (
      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${colors[status] ?? colors.pending}`}>
        {status}
      </span>
    );
  };

  return (
    <>
      <TopBar title="Bank Connections" />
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

        {/* Sync result banner */}
        {syncResult && (
          <div className="mb-4 rounded-lg border border-success/30 bg-success/10 p-4 text-success">
            <div className="flex items-center justify-between">
              <span>
                Sync complete: {syncResult.stats.fetched} fetched, {syncResult.stats.unique} new, {syncResult.stats.duplicates} duplicates skipped.
                {syncResult.stats.unique > 0 && " Head to Reconciliation to review."}
              </span>
              <button onClick={() => setSyncResult(null)} className="text-success hover:text-success/80">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Your Connections</h2>
            <p className="text-sm text-text-secondary">
              Connect your bank accounts via SimpleFIN to automatically import transactions.
            </p>
          </div>
          <button
            onClick={() => setShowWizard(true)}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors"
          >
            Add Connection
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <LoadingState message="Loading connections..." />
        )}

        {/* Connection cards */}
        {!loading && connections.length === 0 && !showWizard && (
          <EmptyState
            icon="connections"
            title="No bank connections"
            description="Connect your bank accounts via SimpleFIN to automatically import transactions."
            action={{ label: "Add Connection", onClick: () => setShowWizard(true) }}
          />
        )}

        {!loading && connections.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {connections.map((conn) => (
              <div
                key={conn.id}
                className="rounded-lg border border-border bg-surface p-5 transition-colors hover:border-border/80"
              >
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <h3 className="font-medium text-text-primary">{conn.name}</h3>
                    <p className="mt-0.5 text-xs text-text-secondary capitalize">{conn.provider}</p>
                  </div>
                  {statusBadge(conn.status)}
                </div>
                <div className="mb-4 space-y-1 text-sm text-text-secondary">
                  <div>
                    <span className="text-text-tertiary">Account:</span> {conn.mappedAccount}
                  </div>
                  <div>
                    <span className="text-text-tertiary">Last sync:</span>{" "}
                    {conn.lastSync
                      ? new Date(conn.lastSync).toLocaleDateString()
                      : "Never"}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleSync(conn.id)}
                    disabled={syncingId === conn.id}
                    className="flex-1 rounded-md bg-accent/20 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/30 transition-colors disabled:opacity-50"
                  >
                    {syncingId === conn.id ? "Syncing..." : "Sync Now"}
                  </button>
                  <button
                    onClick={() => handleDelete(conn.id)}
                    className="rounded-md bg-danger/10 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/20 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Connection Wizard */}
        {showWizard && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-6 shadow-xl">
              {/* Wizard header */}
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text-primary">
                  {wizardStep === "token" && "Connect Bank Account"}
                  {wizardStep === "accounts" && "Discovered Accounts"}
                  {wizardStep === "done" && "Connection Added"}
                </h2>
                <button
                  onClick={resetWizard}
                  className="text-text-secondary hover:text-text-primary"
                >
                  Close
                </button>
              </div>

              {/* Step 1: Enter token */}
              {wizardStep === "token" && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-text-primary">
                      Connection Name
                    </label>
                    <input
                      type="text"
                      value={connectionName}
                      onChange={(e) => setConnectionName(e.target.value)}
                      placeholder="e.g., My Checking Account"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary placeholder-text-tertiary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-text-primary">
                      Beancount Account
                    </label>
                    <input
                      type="text"
                      value={mappedAccount}
                      onChange={(e) => setMappedAccount(e.target.value)}
                      placeholder="e.g., Assets:Bank:Checking"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary placeholder-text-tertiary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-text-primary">
                      SimpleFIN Setup Token
                    </label>
                    <textarea
                      value={setupToken}
                      onChange={(e) => setSetupToken(e.target.value)}
                      placeholder="Paste your SimpleFIN setup token here..."
                      rows={3}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary placeholder-text-tertiary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 font-mono"
                    />
                    <p className="mt-1 text-xs text-text-tertiary">
                      Get a setup token from{" "}
                      <a
                        href="https://beta-bridge.simplefin.org/simplefin/create"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent hover:underline"
                      >
                        SimpleFIN Bridge
                      </a>
                    </p>
                  </div>

                  {wizardError && (
                    <div className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
                      {wizardError}
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      onClick={resetWizard}
                      className="rounded-lg px-4 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddConnection}
                      disabled={wizardLoading}
                      className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors disabled:opacity-50"
                    >
                      {wizardLoading ? "Connecting..." : "Connect"}
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2: Show discovered accounts */}
              {wizardStep === "accounts" && (
                <div className="space-y-4">
                  <p className="text-sm text-text-secondary">
                    Connection established. The following accounts were discovered:
                  </p>
                  {discoveredAccounts.length === 0 ? (
                    <div className="rounded-lg border border-border bg-background p-4 text-center text-sm text-text-tertiary">
                      No accounts found.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {discoveredAccounts.map((acc) => (
                        <div
                          key={acc.id}
                          className="flex items-center justify-between rounded-lg border border-border bg-background p-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-text-primary">
                              {acc.name}
                            </div>
                            <div className="text-xs text-text-tertiary">{acc.org}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-mono text-text-primary">
                              {parseFloat(acc.balance).toLocaleString("en-US", {
                                style: "currency",
                                currency: acc.currency,
                              })}
                            </div>
                            <div className="text-xs text-text-tertiary">{acc.currency}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => {
                        setWizardStep("done");
                      }}
                      className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              )}

              {/* Step 3: Done */}
              {wizardStep === "done" && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-success/30 bg-success/10 p-4 text-center text-success">
                    Bank connection added successfully. You can now sync transactions.
                  </div>
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={resetWizard}
                      className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/80 transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
