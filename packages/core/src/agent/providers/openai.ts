/**
 * OpenAI provider — wraps the OpenAI SDK for the agent.
 * Uses the OpenAI chat completions API with tool calling.
 */

import OpenAI from "openai";
import type {
  LLMProvider,
  ProviderEvent,
  ProviderMessage,
  ToolDefinition,
  ToolCall,
} from "./types.js";

type ChatMessage = OpenAI.ChatCompletionMessageParam;
type ChatTool = OpenAI.ChatCompletionTool;

export function createOpenAIProvider(opts: {
  apiKey: string;
  model: string;
}): LLMProvider {
  const client = new OpenAI({ apiKey: opts.apiKey });

  function convertTools(tools: ToolDefinition[]): ChatTool[] {
    return tools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    }));
  }

  function convertMessages(
    system: string,
    messages: ProviderMessage[],
  ): ChatMessage[] {
    const result: ChatMessage[] = [{ role: "system", content: system }];

    for (const msg of messages) {
      if (msg.role === "user") {
        result.push({ role: "user", content: msg.content });
      } else if (msg.role === "assistant") {
        const assistantMsg: ChatMessage = {
          role: "assistant",
          content: msg.content || null,
        };
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          (assistantMsg as OpenAI.ChatCompletionAssistantMessageParam).tool_calls =
            msg.toolCalls.map((tc) => ({
              id: tc.id,
              type: "function" as const,
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.input),
              },
            }));
        }
        result.push(assistantMsg);
      } else if (msg.role === "tool_results") {
        for (const r of msg.results) {
          result.push({
            role: "tool",
            tool_call_id: r.toolCallId,
            content: r.content,
          });
        }
      }
    }
    return result;
  }

  return {
    async *stream({ system, tools, messages }) {
      const openaiMessages = convertMessages(system, messages);
      const openaiTools = convertTools(tools);

      const stream = await client.chat.completions.create({
        model: opts.model,
        max_tokens: 4096,
        messages: openaiMessages,
        tools: openaiTools.length > 0 ? openaiTools : undefined,
        stream: true,
      });

      let textContent = "";
      // Accumulate tool calls across stream chunks
      const toolCallAccumulator: Map<
        number,
        { id: string; name: string; arguments: string }
      > = new Map();

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta;
        if (!delta) continue;

        // Stream text
        if (delta.content) {
          textContent += delta.content;
          yield { type: "text_delta", text: delta.content };
        }

        // Accumulate tool calls (they come in pieces across chunks)
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const existing = toolCallAccumulator.get(tc.index);
            if (existing) {
              if (tc.function?.arguments) {
                existing.arguments += tc.function.arguments;
              }
            } else {
              toolCallAccumulator.set(tc.index, {
                id: tc.id ?? "",
                name: tc.function?.name ?? "",
                arguments: tc.function?.arguments ?? "",
              });
            }
          }
        }
      }

      // Convert accumulated tool calls
      const toolCalls: ToolCall[] = [];
      for (const [, tc] of toolCallAccumulator) {
        let input: Record<string, unknown> = {};
        try {
          input = JSON.parse(tc.arguments);
        } catch {
          // If JSON parsing fails, pass as raw string
          input = { raw: tc.arguments };
        }
        toolCalls.push({ id: tc.id, name: tc.name, input });
      }

      // Append the assistant message to history BEFORE yielding tool_calls,
      // because the consumer (agent) will push tool_results during the yield,
      // and OpenAI requires: assistant (with tool_calls) → tool messages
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
