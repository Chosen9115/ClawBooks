/**
 * Settings store: read/write API keys and preferences to .clawbooks/settings.yaml
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { parse, stringify } from "yaml";

// ── Types ──────────────────────────────────────────────────────────────────

export interface Settings {
  apiKeys?: {
    anthropic?: string;
    openai?: string;
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

export async function readSettings(settingsPath: string): Promise<Settings> {
  try {
    const content = await readFile(settingsPath, "utf-8");
    const parsed = parse(content) as Settings | null;
    return parsed ?? {};
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw err;
  }
}

export async function writeSettings(
  settingsPath: string,
  data: Settings,
): Promise<void> {
  await mkdir(dirname(settingsPath), { recursive: true });
  const yaml = stringify(data, { indent: 2 });
  await writeFile(settingsPath, yaml, "utf-8");
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Get a specific API key. Checks environment variables first, then settings file.
 */
export async function getApiKey(
  settingsPath: string,
  provider: "anthropic" | "openai",
): Promise<string | undefined> {
  // Environment variables take precedence
  const envVarMap: Record<string, string> = {
    anthropic: "ANTHROPIC_API_KEY",
    openai: "OPENAI_API_KEY",
  };
  const envValue = process.env[envVarMap[provider]];
  if (envValue) return envValue;

  // Fall back to settings file
  const settings = await readSettings(settingsPath);
  return settings.apiKeys?.[provider];
}

/**
 * Save an API key to the settings file.
 */
export async function saveApiKey(
  settingsPath: string,
  provider: "anthropic" | "openai",
  key: string,
): Promise<void> {
  const settings = await readSettings(settingsPath);
  if (!settings.apiKeys) settings.apiKeys = {};
  settings.apiKeys[provider] = key;
  await writeSettings(settingsPath, settings);
}

/**
 * Remove an API key from the settings file.
 */
export async function removeApiKey(
  settingsPath: string,
  provider: "anthropic" | "openai",
): Promise<void> {
  const settings = await readSettings(settingsPath);
  if (settings.apiKeys) {
    delete settings.apiKeys[provider];
  }
  await writeSettings(settingsPath, settings);
}
