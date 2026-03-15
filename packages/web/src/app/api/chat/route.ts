import { NextRequest } from "next/server";
import { createAgent, getApiKey } from "@clawbooks/core";
import { join } from "node:path";
import { getWorkspacePath, getLedgerPath } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resolve which AI provider & API key to use.
 * Priority: Anthropic (env → settings) > OpenAI (env → settings)
 */
async function resolveProvider(settingsPath: string): Promise<{
  provider: "anthropic" | "openai";
  apiKey: string;
} | null> {
  const anthropicKey = await getApiKey(settingsPath, "anthropic");
  if (anthropicKey) return { provider: "anthropic", apiKey: anthropicKey };

  const openaiKey = await getApiKey(settingsPath, "openai");
  if (openaiKey) return { provider: "openai", apiKey: openaiKey };

  return null;
}

export async function POST(request: NextRequest) {
  const { message, history } = (await request.json()) as {
    message: string;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
  };

  if (!message || typeof message !== "string") {
    return new Response(JSON.stringify({ error: "message is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const workspace = getWorkspacePath();
  const settingsPath = join(workspace, ".clawbooks", "settings.yaml");

  const resolved = await resolveProvider(settingsPath);
  if (!resolved) {
    return new Response(
      JSON.stringify({ error: "No API key configured. Add one in Settings." }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const ledgerPath = getLedgerPath();
  const skillsDir = join(workspace, "skills");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const agent = await createAgent({
          apiKey: resolved.apiKey,
          provider: resolved.provider,
          workspace: {
            ledgerPath,
            workspacePath: workspace,
            importPath: join(workspace, "import"),
          },
          skillsDir,
        });

        // Seed conversation history so the agent has context from prior turns
        if (history?.length) {
          agent.seedHistory(history);
        }

        for await (const event of agent.chat(message)) {
          const data = JSON.stringify(event);
          controller.enqueue(encoder.encode(`data: ${data}\n\n`));
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (error) {
        const errMsg =
          error instanceof Error ? error.message : "Unknown error";
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "error", content: errMsg })}\n\n`,
          ),
        );
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
