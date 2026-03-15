"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useChatStore, type ChatMessage } from "@/lib/chat-store";
import { useUIStore } from "@/lib/ui-store";
import { X, Trash2, Send, Square, Sparkles } from "lucide-react";

const SUGGESTED_QUESTIONS = [
  "What's my net income this month?",
  "Categorize my recent imports",
  "Show unbalanced transactions",
  "How much did I spend on food?",
];

export function ChatPanel() {
  const open = useUIStore((s) => s.chatOpen);
  const setChatOpen = useUIStore((s) => s.setChatOpen);
  const pathname = usePathname();

  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const {
    messages,
    isStreaming,
    addMessage,
    appendToLastMessage,
    addToolCallToLastMessage,
    setToolResultOnLastMessage,
    setStreaming,
    clearMessages,
    hydrate,
  } = useChatStore();

  // Restore chat from sessionStorage on mount
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Cmd+K global shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        useUIStore.getState().toggleChat();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const sendMessage = useCallback(
    async (text?: string) => {
      const trimmed = (text ?? input).trim();
      if (!trimmed || isStreaming) return;

      setInput("");
      addMessage({ role: "user", content: trimmed });
      addMessage({ role: "assistant", content: "" });
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const history = messages.map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history,
            context: { pathname },
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const err = await response
            .json()
            .catch(() => ({ error: "Request failed" }));
          appendToLastMessage(err.error ?? "Request failed");
          setStreaming(false);
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          appendToLastMessage("No response stream");
          setStreaming(false);
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine.startsWith("data: ")) continue;

            const payload = trimmedLine.slice(6);
            if (payload === "[DONE]") continue;

            try {
              const event = JSON.parse(payload) as {
                type: string;
                content: string;
                toolName?: string;
              };

              switch (event.type) {
                case "text":
                  appendToLastMessage(event.content);
                  break;
                case "tool_call":
                  addToolCallToLastMessage(event.toolName!, event.content);
                  break;
                case "tool_result":
                  setToolResultOnLastMessage(event.toolName!, event.content);
                  break;
                case "error":
                  appendToLastMessage(`\n\nError: ${event.content}`);
                  break;
              }
            } catch {
              // skip malformed JSON
            }
          }
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          appendToLastMessage(
            `\n\nConnection error: ${(error as Error).message}`,
          );
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      input,
      isStreaming,
      messages,
      pathname,
      addMessage,
      appendToLastMessage,
      addToolCallToLastMessage,
      setToolResultOnLastMessage,
      setStreaming,
    ],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  if (!open) return null;

  return (
    <div className="fixed right-0 top-0 z-50 flex h-screen w-full flex-col border-l border-border bg-surface shadow-2xl sm:w-96">
      {/* Header */}
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-text">AI Accountant</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={clearMessages}
            className="rounded-md p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Clear chat history"
            title="Clear chat"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setChatOpen(false)}
            className="rounded-md p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Close chat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-6 px-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
              <Sparkles className="h-6 w-6 text-accent" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-text">
                Ask your AI accountant
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Questions about your books, categorization, reports, and more.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  className="rounded-md border border-border px-3 py-2 text-left text-xs text-text-secondary transition-colors hover:border-accent/30 hover:bg-surface-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} />
        ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border px-4 py-3">
        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your books..."
            rows={1}
            className="flex-1 resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-text placeholder:text-text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
            disabled={isStreaming}
          />
          {isStreaming ? (
            <button
              onClick={stopStreaming}
              className="flex items-center justify-center rounded-md bg-danger px-3 py-2 text-white transition-colors hover:bg-danger/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
              aria-label="Stop generating"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim()}
              className="flex items-center justify-center rounded-md bg-accent px-3 py-2 text-white transition-colors hover:bg-accent-hover disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
          isUser
            ? "bg-accent text-white"
            : "bg-surface-hover text-text"
        }`}
      >
        {message.content ? (
          <div className="whitespace-pre-wrap break-words">
            {message.content}
          </div>
        ) : (
          !message.toolCalls?.length && (
            <span className="inline-block animate-pulse text-text-muted">
              Thinking...
            </span>
          )
        )}

        {message.toolCalls?.map((tc, i) => (
          <ToolCallBlock key={i} toolCall={tc} />
        ))}
      </div>
    </div>
  );
}

function ToolCallBlock({
  toolCall,
}: {
  toolCall: { name: string; input: string; result?: string };
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-2 rounded border border-border bg-background text-xs">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-text-secondary transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span
          className="inline-block transition-transform"
          style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
        >
          &#9654;
        </span>
        <span className="font-mono font-medium">{toolCall.name}</span>
        {toolCall.result ? (
          <span className="ml-auto text-success">done</span>
        ) : (
          <span className="ml-auto animate-pulse text-text-muted">
            running...
          </span>
        )}
      </button>
      {expanded && (
        <div className="border-t border-border px-2 py-1.5 space-y-1">
          <div>
            <span className="font-medium text-text-muted">Input:</span>
            <pre className="mt-0.5 overflow-x-auto whitespace-pre-wrap text-text-secondary">
              {formatJson(toolCall.input)}
            </pre>
          </div>
          {toolCall.result && (
            <div>
              <span className="font-medium text-text-muted">Result:</span>
              <pre className="mt-0.5 max-h-40 overflow-y-auto whitespace-pre-wrap text-text-secondary">
                {toolCall.result.length > 500
                  ? toolCall.result.slice(0, 500) + "..."
                  : toolCall.result}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatJson(str: string): string {
  try {
    return JSON.stringify(JSON.parse(str), null, 2);
  } catch {
    return str;
  }
}
