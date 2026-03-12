import Anthropic from "@anthropic-ai/sdk";

type MessageParam = Anthropic.MessageParam;
type ContentBlockParam = Anthropic.ContentBlockParam;
type ToolResultBlockParam = Anthropic.ToolResultBlockParam;
import { TOOLS, executeTool, type WorkspaceConfig } from "./tools.js";
import { loadSkills, buildSystemPrompt } from "./skills.js";

export type AgentConfig = {
  apiKey: string;
  model?: string;
  workspace: WorkspaceConfig;
  skillsDir: string;
};

export type AgentEvent =
  | { type: "text"; content: string; toolName?: undefined }
  | { type: "tool_call"; content: string; toolName: string }
  | { type: "tool_result"; content: string; toolName: string }
  | { type: "error"; content: string; toolName?: undefined };

const DEFAULT_MODEL = "claude-sonnet-4-20250514";
const MAX_TOOL_ROUNDS = 25;

export type Agent = {
  chat(message: string): AsyncGenerator<AgentEvent>;
  getMessages(): MessageParam[];
  resetMessages(): void;
};

/**
 * Create an agent instance configured with the Claude API, tools, and skills.
 */
export async function createAgent(config: AgentConfig): Promise<Agent> {
  const client = new Anthropic({ apiKey: config.apiKey });
  const model = config.model ?? DEFAULT_MODEL;

  // Load skills and build system prompt
  const skills = await loadSkills(config.skillsDir);
  const systemPrompt = buildSystemPrompt(skills, config.workspace);

  // Conversation history
  const messages: MessageParam[] = [];

  async function* chat(userMessage: string): AsyncGenerator<AgentEvent> {
    // Add user message to history
    messages.push({ role: "user", content: userMessage });

    let toolRounds = 0;

    while (toolRounds < MAX_TOOL_ROUNDS) {
      toolRounds++;

      // Call Claude with streaming
      const stream = client.messages.stream({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        tools: TOOLS,
        messages,
      });

      // Collect the full response while streaming text to the caller
      let currentText = "";
      const toolUseBlocks: Array<{
        id: string;
        name: string;
        input: Record<string, unknown>;
      }> = [];

      // Stream text delta events
      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          currentText += event.delta.text;
          yield { type: "text", content: event.delta.text };
        }
      }

      // Get the final message to inspect tool use blocks
      const finalMessage = await stream.finalMessage();

      // Extract tool_use blocks from the response
      for (const block of finalMessage.content) {
        if (block.type === "tool_use") {
          toolUseBlocks.push({
            id: block.id,
            name: block.name,
            input: block.input as Record<string, unknown>,
          });
        }
      }

      // Add assistant response to conversation history
      messages.push({ role: "assistant", content: finalMessage.content });

      // If no tool calls, the conversation turn is complete
      if (toolUseBlocks.length === 0) {
        return;
      }

      // Execute each tool call and collect results
      const toolResults: ToolResultBlockParam[] = [];

      for (const toolCall of toolUseBlocks) {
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
            config.workspace
          );
        } catch (err) {
          result = `Tool execution error: ${err instanceof Error ? err.message : String(err)}`;
        }

        yield {
          type: "tool_result",
          content: result,
          toolName: toolCall.name,
        };

        toolResults.push({
          type: "tool_result",
          tool_use_id: toolCall.id,
          content: result,
        });
      }

      // Add tool results as a user message and loop back for Claude's next response
      messages.push({
        role: "user",
        content: toolResults as ContentBlockParam[],
      });
    }

    // If we hit the max rounds, yield an error
    yield {
      type: "error",
      content: `Agent reached maximum tool-use rounds (${MAX_TOOL_ROUNDS}). Stopping to prevent infinite loops.`,
    };
  }

  return {
    chat,
    getMessages: () => [...messages],
    resetMessages: () => {
      messages.length = 0;
    },
  };
}
