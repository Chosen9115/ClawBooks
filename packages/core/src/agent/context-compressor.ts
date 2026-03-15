/**
 * Context compressor — Hermes-inspired strategy for managing conversation context.
 *
 * When conversation history exceeds a token threshold:
 * 1. Keep the first KEEP_HEAD turns (initial context)
 * 2. Keep the last KEEP_TAIL turns (recent context)
 * 3. Summarize everything in between into a compact "[CONTEXT SUMMARY]" message
 * 4. Preserve tool-call/result pairing integrity
 */

import type { ProviderMessage } from "./providers/types.js";

const KEEP_HEAD = 2; // first N user/assistant turns to always keep
const KEEP_TAIL = 4; // last N messages to always keep (recent context)

// Rough token estimate: ~4 chars per token
function estimateTokens(messages: ProviderMessage[]): number {
  let chars = 0;
  for (const msg of messages) {
    if (msg.role === "user" || msg.role === "assistant") {
      chars += (msg.content?.length ?? 0);
    }
    if (msg.role === "assistant" && msg.toolCalls) {
      for (const tc of msg.toolCalls) {
        chars += JSON.stringify(tc.input).length + tc.name.length;
      }
    }
    if (msg.role === "tool_results") {
      for (const r of msg.results) {
        chars += r.content.length;
      }
    }
  }
  return Math.ceil(chars / 4);
}

/**
 * Check if compression is needed. Returns true when estimated tokens
 * exceed the threshold.
 */
export function shouldCompress(
  messages: ProviderMessage[],
  maxTokens: number,
): boolean {
  return estimateTokens(messages) > maxTokens;
}

/**
 * Find the boundary index where "head" ends (past the first N user turns).
 * Aligns forward past any orphaned tool results.
 */
function findHeadBoundary(messages: ProviderMessage[]): number {
  let userTurns = 0;
  let i = 0;
  for (; i < messages.length; i++) {
    if (messages[i].role === "user") {
      userTurns++;
      if (userTurns > KEEP_HEAD) break;
    }
  }
  // Align forward past any trailing assistant+tool_results pairs
  while (i < messages.length && messages[i].role !== "user") {
    i++;
  }
  return i;
}

/**
 * Find the boundary index where "tail" starts (last N messages).
 * Aligns backward to avoid splitting tool-call/result pairs.
 */
function findTailBoundary(messages: ProviderMessage[]): number {
  let idx = Math.max(0, messages.length - KEEP_TAIL);
  // Align backward: don't start on a tool_results message (orphaned)
  while (idx > 0 && messages[idx].role === "tool_results") {
    idx--;
  }
  // Also don't start on an assistant message that has tool calls
  // (its results would be in the middle section)
  while (
    idx > 0 &&
    messages[idx].role === "assistant" &&
    (messages[idx] as Extract<ProviderMessage, { role: "assistant" }>).toolCalls?.length
  ) {
    idx--;
  }
  return idx;
}

/**
 * Compress the middle section of conversation history into a summary.
 * Returns a new messages array with the middle replaced by a summary message.
 */
export function compressMessages(
  messages: ProviderMessage[],
): ProviderMessage[] {
  if (messages.length <= KEEP_HEAD + KEEP_TAIL + 2) {
    return messages; // too short to compress
  }

  const headEnd = findHeadBoundary(messages);
  const tailStart = findTailBoundary(messages);

  if (headEnd >= tailStart) {
    return messages; // boundaries overlap, nothing to compress
  }

  const head = messages.slice(0, headEnd);
  const middle = messages.slice(headEnd, tailStart);
  const tail = messages.slice(tailStart);

  if (middle.length === 0) {
    return messages;
  }

  // Build a summary of the middle section
  const summary = buildSummary(middle);

  // Insert as a user message + assistant acknowledgment pair
  // so both providers handle it correctly
  const compressedMiddle: ProviderMessage[] = [
    {
      role: "user",
      content: `[CONTEXT SUMMARY — earlier conversation compressed]\n\n${summary}\n\n[End of summary. Continue from here.]`,
    },
    {
      role: "assistant",
      content: "Understood. I have the context from our earlier conversation. How can I help?",
    },
  ];

  return [...head, ...compressedMiddle, ...tail];
}

/**
 * Build a text summary from a set of messages.
 * Extracts key actions, decisions, and results without the full verbosity.
 */
function buildSummary(messages: ProviderMessage[]): string {
  const parts: string[] = [];

  for (const msg of messages) {
    if (msg.role === "user") {
      // Keep user messages short
      const content = msg.content;
      if (content.length > 200) {
        parts.push(`User asked: ${content.slice(0, 200)}...`);
      } else {
        parts.push(`User asked: ${content}`);
      }
    } else if (msg.role === "assistant") {
      const content = msg.content;
      if (msg.toolCalls?.length) {
        const toolNames = msg.toolCalls.map((tc) => tc.name).join(", ");
        parts.push(`Assistant used tools: ${toolNames}`);
      }
      if (content) {
        if (content.length > 300) {
          parts.push(`Assistant said: ${content.slice(0, 300)}...`);
        } else {
          parts.push(`Assistant said: ${content}`);
        }
      }
    } else if (msg.role === "tool_results") {
      for (const r of msg.results) {
        if (r.content.length > 200) {
          parts.push(`Tool result: ${r.content.slice(0, 200)}...`);
        } else {
          parts.push(`Tool result: ${r.content}`);
        }
      }
    }
  }

  return parts.join("\n");
}
