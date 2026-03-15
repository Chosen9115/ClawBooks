"use client";

import { useEffect, useState, useCallback } from "react";
import { TopBar } from "@/components/layout/top-bar";

interface SettingsInfo {
  workspace: string | null;
  ledgerFile: string | null;
  accountCount: number;
  transactionCount: number;
}

interface ApiKeyStatus {
  set: boolean;
  source: "env" | "settings" | null;
  masked: string | null;
}

interface SettingsData {
  apiKeys: {
    anthropic: ApiKeyStatus;
    openai: ApiKeyStatus;
  };
}

export default function SettingsPage() {
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [editingKey, setEditingKey] = useState<"anthropic" | "openai" | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadSettings = useCallback(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => setSettings(data))
      .catch(() => {});
  }, []);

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

    loadSettings();
  }, [loadSettings]);

  async function handleSaveKey(provider: "anthropic" | "openai") {
    if (!keyInput.trim()) return;

    setSaving(true);
    setSaveMessage(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey: keyInput.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Failed to save");
      }

      setSaveMessage({ type: "success", text: `${provider === "openai" ? "OpenAI" : "Anthropic"} API key saved` });
      setEditingKey(null);
      setKeyInput("");
      loadSettings();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save",
      });
    } finally {
      setSaving(false);
    }
  }

  function renderKeyRow(
    provider: "anthropic" | "openai",
    label: string,
    status: ApiKeyStatus | undefined,
  ) {
    const isEditing = editingKey === provider;

    return (
      <div key={provider}>
        <label className="block text-sm font-medium text-text-secondary">
          {label}
        </label>
        {isEditing ? (
          <div className="mt-1 flex gap-2">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={`Paste your ${label}…`}
              className="flex-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-text placeholder:text-text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveKey(provider);
                if (e.key === "Escape") {
                  setEditingKey(null);
                  setKeyInput("");
                }
              }}
            />
            <button
              onClick={() => handleSaveKey(provider)}
              disabled={saving || !keyInput.trim()}
              className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              onClick={() => {
                setEditingKey(null);
                setKeyInput("");
              }}
              className="rounded-md border border-border px-3 py-2 text-sm text-text-secondary hover:bg-background"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="mt-1 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {status?.set ? (
                <>
                  <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
                  <span className="font-mono text-sm text-text-secondary">
                    {status.masked}
                  </span>
                  {status.source === "env" && (
                    <span className="rounded bg-background px-1.5 py-0.5 text-xs text-text-muted">
                      env
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="inline-block h-2 w-2 rounded-full bg-red-500/60" />
                  <span className="text-sm text-text-muted">Not configured</span>
                </>
              )}
            </div>
            <button
              onClick={() => {
                setEditingKey(provider);
                setKeyInput("");
                setSaveMessage(null);
              }}
              className="rounded-md border border-border px-3 py-1.5 text-sm text-text-secondary hover:bg-background hover:text-text"
            >
              {status?.set ? "Update" : "Add Key"}
            </button>
          </div>
        )}
      </div>
    );
  }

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

            {saveMessage && (
              <div
                className={`mb-4 rounded-md px-3 py-2 text-sm ${
                  saveMessage.type === "success"
                    ? "bg-green-500/10 text-green-400"
                    : "bg-red-500/10 text-red-400"
                }`}
              >
                {saveMessage.text}
              </div>
            )}

            <div className="space-y-4">
              {renderKeyRow("anthropic", "Anthropic API Key", settings?.apiKeys?.anthropic)}
              {renderKeyRow("openai", "OpenAI API Key", settings?.apiKeys?.openai)}
            </div>

            <p className="mt-4 text-xs text-text-muted">
              Keys are stored locally in{" "}
              <code className="rounded bg-background px-1 py-0.5 text-accent">
                .clawbooks/settings.yaml
              </code>
              . Environment variables take precedence if set.
            </p>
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
