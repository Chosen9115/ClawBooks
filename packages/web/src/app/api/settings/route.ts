import { NextResponse } from "next/server";
import { readSettings, writeSettings } from "@clawbooks/core";
import { getWorkspacePath } from "@/lib/workspace";
import { join } from "node:path";

function getSettingsPath() {
  return join(getWorkspacePath(), ".clawbooks", "settings.yaml");
}

/**
 * GET /api/settings — return settings with API keys masked
 */
export async function GET() {
  try {
    const settings = await readSettings(getSettingsPath());

    // Mask API keys for display (show last 4 chars only)
    const masked = {
      apiKeys: {
        anthropic: maskKey(
          process.env.ANTHROPIC_API_KEY ?? settings.apiKeys?.anthropic,
          !!process.env.ANTHROPIC_API_KEY,
        ),
        openai: maskKey(
          process.env.OPENAI_API_KEY ?? settings.apiKeys?.openai,
          !!process.env.OPENAI_API_KEY,
        ),
      },
    };

    return NextResponse.json(masked);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load settings" },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/settings — save API keys
 */
export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      provider: "anthropic" | "openai";
      apiKey: string;
    };

    if (!body.provider || !body.apiKey) {
      return NextResponse.json(
        { error: "provider and apiKey are required" },
        { status: 400 },
      );
    }

    if (!["anthropic", "openai"].includes(body.provider)) {
      return NextResponse.json(
        { error: "provider must be 'anthropic' or 'openai'" },
        { status: 400 },
      );
    }

    const settingsPath = getSettingsPath();
    const settings = await readSettings(settingsPath);
    if (!settings.apiKeys) settings.apiKeys = {};
    settings.apiKeys[body.provider] = body.apiKey;
    await writeSettings(settingsPath, settings);

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save settings" },
      { status: 500 },
    );
  }
}

function maskKey(
  key: string | undefined,
  fromEnv: boolean,
): { set: boolean; source: "env" | "settings" | null; masked: string | null } {
  if (!key) return { set: false, source: null, masked: null };
  const last4 = key.slice(-4);
  return {
    set: true,
    source: fromEnv ? "env" : "settings",
    masked: `${"•".repeat(Math.max(0, key.length - 4))}${last4}`,
  };
}
