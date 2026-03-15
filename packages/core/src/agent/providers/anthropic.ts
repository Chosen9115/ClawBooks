/**
 * Anthropic provider — wraps @anthropic-ai/sdk for the agent.
 */

import Anthropic from "@anthropic-ai/sdk";
import type {
  LLMProvider,
  ProviderEvent,
  ProviderMessage,
  ToolDefinition,
  ToolCall,
} from "./types.js";

type AnthropicMessage = Anthropic.MessageParam;
type AnthropicTool = Anthropic.Tool;
type AnthropicContentBlock = Anthropic.ContentBlockParam;

export function createAnthropicProvider(opts: {
  apiKey: string;
  model: string;
}): LLMProvider {
  const client = new Anthropic({ apiKey: opts.apiKey });

  function convertTools(tools: ToolDefinition[]): AnthropicTool[] {
    return tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema as AnthropicTool["input_schema"],
    }));
  }

  function convertMessages(messages: ProviderMessage[]): AnthropicMessage[] {
    const result: AnthropicMessage[] = [];
    for (const msg of messages) {
      if (msg.role === "user") {
        result.push({ role: "user", content: msg.content });
      } else if (msg.role === "assistant") {
        const content: AnthropicContentBlock[] = [];
        if (msg.content) {
          content.push({ type: "text", text: msg.content });
        }
        if (msg.toolCalls) {
          for (const tc of msg.toolCalls) {
            content.push({
              type: "tool_use",
              id: tc.id,
              name: tc.name,
              input: tc.input,
            });
          }
        }
        result.push({ role: "assistant", content });
      } else if (msg.role === "tool_results") {
        const blocks: AnthropicContentBlock[] = msg.results.map((r) => ({
          type: "tool_result" as const,
          tool_use_id: r.toolCallId,
          content: r.content,
        }));
        result.push({ role: "user", content: blocks });
      }
    }
    return result;
  }

  return {
    async *stream({ system, tools, messages }) {
      const anthropicMessages = convertMessages(messages);
      const anthropicTools = convertTools(tools);

      const stream = client.messages.stream({
        model: opts.model,
        max_tokens: 4096,
        system,
        tools: anthropicTools,
        messages: anthropicMessages,
      });

      // Stream text deltas
      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          yield { type: "text_delta", text: event.delta.text };
        }
      }

      // Extract tool calls from final message
      const finalMessage = await stream.finalMessage();
      const toolCalls: ToolCall[] = [];
      let textContent = "";

      for (const block of finalMessage.content) {
        if (block.type === "tool_use") {
          toolCalls.push({
            id: block.id,
            name: block.name,
            input: block.input as Record<string, unknown>,
          });
        } else if (block.type === "text") {
          textContent += block.text;
        }
      }

      // Append the assistant message to history BEFORE yielding tool_calls,
      // because the consumer (agent) will push tool_results during the yield
      messages.push({
        role: "assistant",
        content: textContent,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      });

      if (toolCalls.length > 0) {
        yield { type: "tool_calls", toolCalls };
      }
    },
  };
}
