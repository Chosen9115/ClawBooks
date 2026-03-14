"use client";

import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/top-bar";

interface SettingsInfo {
  workspace: string | null;
  ledgerFile: string | null;
  accountCount: number;
  transactionCount: number;
}

export default function SettingsPage() {
  const [info, setInfo] = useState<SettingsInfo | null>(null);

  useEffect(() => {
    fetch("/api/summary")
      .then((r) => r.json())
      .then((data) => {
        setInfo({
          workspace: null,
          ledgerFile: null,
          accountCount: data.accountCount ?? 0,
          transactionCount: data.transactionCount ?? 0,
        });
      })
      .catch(() => {
        setInfo({
          workspace: null,
          ledgerFile: null,
          accountCount: 0,
          transactionCount: 0,
        });
      });
  }, []);

  return (
    <>
      <TopBar title="Settings" />
      <main className="flex-1 overflow-auto p-6">
        <div className="max-w-2xl space-y-6">
          {/* Workspace */}
          <div className="rounded-lg border border-border bg-surface p-6">
            <h2 className="mb-4 text-lg font-semibold text-text">Workspace</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary">
                  Workspace Path
                </label>
                <p className="mt-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-text">
                  {info?.workspace ?? "Set via CLAWBOOKS_WORKSPACE env var"}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary">
                  Ledger File
                </label>
                <p className="mt-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-text">
                  {info?.ledgerFile ?? "main.beancount (default)"}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-text-secondary">
                    Accounts
                  </label>
                  <p className="mt-1 text-lg font-semibold text-text">
                    {info?.accountCount ?? "--"}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary">
                    Transactions
                  </label>
                  <p className="mt-1 text-lg font-semibold text-text">
                    {info?.transactionCount ?? "--"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* API Configuration */}
          <div className="rounded-lg border border-border bg-surface p-6">
            <h2 className="mb-4 text-lg font-semibold text-text">
              API Configuration
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-text-secondary">
                  Anthropic API Key
                </label>
                <p className="mt-1 text-sm text-text-muted">
                  Set via{" "}
                  <code className="rounded bg-background px-1.5 py-0.5 text-accent">
                    ANTHROPIC_API_KEY
                  </code>{" "}
                  environment variable
                </p>
              </div>
            </div>
          </div>

          {/* Theme */}
          <div className="rounded-lg border border-border bg-surface p-6">
            <h2 className="mb-4 text-lg font-semibold text-text">
              Appearance
            </h2>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-text">Theme</p>
                <p className="text-xs text-text-muted">
                  Currently using dark theme
                </p>
              </div>
              <span className="rounded-md border border-border bg-background px-3 py-1.5 text-sm text-text-secondary">
                Dark
              </span>
            </div>
          </div>

          {/* About */}
          <div className="rounded-lg border border-border bg-surface p-6">
            <h2 className="mb-4 text-lg font-semibold text-text">About</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-text-secondary">Version</span>
                <span className="font-mono text-text">0.1.0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Runtime</span>
                <span className="font-mono text-text">Next.js 15</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Engine</span>
                <span className="font-mono text-text">beancount</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">AI</span>
                <span className="font-mono text-text">Claude (Anthropic)</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
