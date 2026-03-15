/**
 * Provider-agnostic types for the LLM layer.
 * Both Anthropic and OpenAI adapters conform to this interface.
 */

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

export type ToolCall = {
  id: string;
  name: string;
  input: Record<string, unknown>;
};

export type ToolResult = {
  toolCallId: string;
  content: string;
};

/** A single streaming chunk from the provider. */
export type ProviderEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_calls"; toolCalls: ToolCall[] };

/** Conversation message in provider-agnostic format. */
export type ProviderMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool_results"; results: ToolResult[] };

/**
 * LLM provider interface.
 * Implementations handle the SDK-specific details of streaming,
 * tool calling, and message history.
 */
export interface LLMProvider {
  /**
   * Stream a response from the LLM.
   * Yields text deltas as they arrive, then a final tool_calls event if any.
   * Also appends the assistant message to the provided history array.
   */
  stream(opts: {
    system: string;
    tools: ToolDefinition[];
    messages: ProviderMessage[];
  }): AsyncGenerator<ProviderEvent>;
}
