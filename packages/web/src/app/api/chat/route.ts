import { NextRequest } from "next/server";
import { createAgent } from "@clawbooks/core";
import { join } from "node:path";
import { getWorkspacePath, getLedgerPath } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY not set" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const workspace = getWorkspacePath();
  const ledgerPath = getLedgerPath();

  // Skills directory — check workspace first, then monorepo location
  const skillsDir = join(workspace, "skills");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const agent = await createAgent({
          apiKey,
          workspace: {
            ledgerPath,
            workspacePath: workspace,
            importPath: join(workspace, "import"),
          },
          skillsDir,
        });

        // Replay history by feeding previous turns to the agent
        if (history?.length) {
          for (const msg of history) {
            if (msg.role === "user") {
              // Consume the generator fully to replay the turn
              // We skip replaying — instead we just send the latest message.
              // The agent manages its own message history, so replaying would
              // require re-running Claude calls. Instead, we treat each request
              // as a fresh conversation with context provided in the message.
            }
          }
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
