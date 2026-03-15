import { TOOLS, executeTool, type WorkspaceConfig } from "./tools.js";
import { loadSkills, buildSystemPrompt } from "./skills.js";
import {
  createAnthropicProvider,
  createOpenAIProvider,
  type LLMProvider,
  type ProviderMessage,
  type ToolDefinition,
} from "./providers/index.js";
import { shouldCompress, compressMessages } from "./context-compressor.js";

export type AgentConfig = {
  apiKey: string;
  provider?: "anthropic" | "openai";
  model?: string;
  workspace: WorkspaceConfig;
  skillsDir: string;
};

export type AgentEvent =
  | { type: "text"; content: string; toolName?: undefined }
  | { type: "tool_call"; content: string; toolName: string }
  | { type: "tool_result"; content: string; toolName: string }
  | { type: "error"; content: string; toolName?: undefined };

const DEFAULT_MODELS: Record<string, string> = {
  anthropic: "claude-sonnet-4-20250514",
  openai: "gpt-4o-mini",
};
const MAX_TOOL_ROUNDS = 25;

// Context compression thresholds (in estimated tokens)
const CONTEXT_LIMITS: Record<string, number> = {
  anthropic: 80_000,  // ~50% of Claude's 200k context
  openai: 12_000,     // conservative for low-tier OpenAI plans
};

export type Agent = {
  chat(message: string): AsyncGenerator<AgentEvent>;
  getMessages(): ProviderMessage[];
  resetMessages(): void;
  /** Pre-seed conversation history (for restoring context across requests). */
  seedHistory(history: Array<{ role: "user" | "assistant"; content: string }>): void;
};

/** Convert Anthropic-style tool definitions to provider-agnostic format. */
function convertTools(): ToolDefinition[] {
  return TOOLS.map((t) => ({
    name: t.name,
    description: t.description ?? "",
    inputSchema: t.input_schema as Record<string, unknown>,
  }));
}

/**
 * Create an agent instance configured with an LLM provider, tools, and skills.
 */
export async function createAgent(config: AgentConfig): Promise<Agent> {
  const providerName = config.provider ?? "anthropic";
  const model = config.model ?? DEFAULT_MODELS[providerName];

  // Create the appropriate LLM provider
  let provider: LLMProvider;
  if (providerName === "openai") {
    provider = createOpenAIProvider({ apiKey: config.apiKey, model });
  } else {
    provider = createAnthropicProvider({ apiKey: config.apiKey, model });
  }

  // Load skills and build system prompt
  const skills = await loadSkills(config.skillsDir);
  const systemPrompt = buildSystemPrompt(skills, config.workspace);

  const tools = convertTools();
  let messages: ProviderMessage[] = [];

  const contextLimit = CONTEXT_LIMITS[providerName] ?? 80_000;

  async function* chat(userMessage: string): AsyncGenerator<AgentEvent> {
    messages.push({ role: "user", content: userMessage });

    // Compress context if it's getting too large (Hermes-style)
    if (shouldCompress(messages, contextLimit)) {
      messages = compressMessages(messages);
    }

    let toolRounds = 0;

    while (toolRounds < MAX_TOOL_ROUNDS) {
      toolRounds++;

      // Stream from the provider — it appends the assistant message to history
      let hasToolCalls = false;

      for await (const event of provider.stream({
        system: systemPrompt,
        tools,
        messages,
      })) {
        if (event.type === "text_delta") {
          yield { type: "text", content: event.text };
        } else if (event.type === "tool_calls") {
          hasToolCalls = true;

          // Execute each tool call
          const results = [];
          for (const toolCall of event.toolCalls) {
            yield {
              type: "tool_call",
              content: JSON.stringify(toolCall.input),
              toolName: toolCall.name,
            };

            let result: string;
            try {
              result = await executeTool(
                toolCall.name,
                toolCall.input,
                config.workspace,
              );
            } catch (err) {
              result = `Tool execution error: ${err instanceof Error ? err.message : String(err)}`;
            }

            yield {
              type: "tool_result",
              content: result,
              toolName: toolCall.name,
            };

            results.push({ toolCallId: toolCall.id, content: result });
          }

          // Add tool results to history and loop for the next response
          messages.push({ role: "tool_results", results });

          // Check for compression after tool results (they can be large)
          if (shouldCompress(messages, contextLimit)) {
            messages = compressMessages(messages);
          }
        }
      }

      // If no tool calls were made, the turn is complete
      if (!hasToolCalls) {
        return;
      }
    }

    yield {
      type: "error",
      content: `Agent reached maximum tool-use rounds (${MAX_TOOL_ROUNDS}). Stopping to prevent infinite loops.`,
    };
  }

  return {
    chat,
    getMessages: () => [...messages],
    resetMessages: () => {
      messages = [];
    },
    seedHistory(history) {
      for (const msg of history) {
        if (msg.content) {
          messages.push({ role: msg.role, content: msg.content });
        }
      }
      // Compress seeded history if it's already too large
      if (shouldCompress(messages, contextLimit)) {
        messages = compressMessages(messages);
      }
    },
  };
}
