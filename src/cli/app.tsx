/**
 * Main ink (React for terminals) chat application.
 * Provides a streaming chat interface wired to the ClawBooks agent.
 */

import React, { useState, useCallback, useEffect, useRef } from "react";
import { render as inkRender, Box, Text, useApp, useInput } from "ink";
import Spinner from "ink-spinner";
import TextInput from "ink-text-input";
import { createAgent, type AgentEvent, type Agent } from "../agent/agent.js";
import { log } from "../utils/logger.js";

// ── Types ───────────────────────────────────────────────────────────────────

type ChatMessage = {
  id: number;
  role: "user" | "assistant" | "tool_call" | "tool_result" | "error";
  content: string;
  toolName?: string;
};

type AppProps = {
  apiKey: string;
  workspace: {
    ledgerPath: string;
    workspacePath: string;
    importPath: string;
  };
  skillsDir: string;
};

// ── Components ──────────────────────────────────────────────────────────────

function WelcomeBanner({ workspacePath }: { workspacePath: string }) {
  return (
    <Box flexDirection="column" paddingX={1} marginBottom={1}>
      <Box borderStyle="round" borderColor="cyan" paddingX={2} paddingY={0}>
        <Text bold color="cyan">
          {"  ClawBooks  "}
        </Text>
        <Text dimColor> AI Accountant</Text>
      </Box>
      <Box paddingX={1}>
        <Text dimColor>Workspace: </Text>
        <Text color="yellow">{workspacePath}</Text>
      </Box>
      <Box paddingX={1}>
        <Text dimColor>Type a message to chat, or </Text>
        <Text color="gray" italic>
          Ctrl+C
        </Text>
        <Text dimColor> to exit.</Text>
      </Box>
    </Box>
  );
}

function MessageView({ message }: { message: ChatMessage }) {
  switch (message.role) {
    case "user":
      return (
        <Box paddingX={1} marginTop={1}>
          <Text bold color="green">
            {"You: "}
          </Text>
          <Text>{message.content}</Text>
        </Box>
      );

    case "assistant":
      return (
        <Box paddingX={1}>
          <Text bold color="cyan">
            {"Agent: "}
          </Text>
          <Text>{message.content}</Text>
        </Box>
      );

    case "tool_call":
      return (
        <Box paddingX={1}>
          <Text color="magenta">
            {"  \u27F3 Running "}
          </Text>
          <Text bold color="magenta">
            {message.toolName}
          </Text>
          <Text color="magenta">...</Text>
        </Box>
      );

    case "tool_result":
      return (
        <Box paddingX={1}>
          <Text color="gray">
            {"  \u2713 "}{message.toolName}{": "}
          </Text>
          <Text dimColor>
            {message.content.length > 200
              ? message.content.slice(0, 200) + "..."
              : message.content}
          </Text>
        </Box>
      );

    case "error":
      return (
        <Box paddingX={1}>
          <Text bold color="red">
            {"Error: "}
          </Text>
          <Text color="red">{message.content}</Text>
        </Box>
      );
  }
}

function ChatApp({ apiKey, workspace, skillsDir }: AppProps) {
  const { exit } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [activeToolCall, setActiveToolCall] = useState<string | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const nextId = useRef(0);

  const getId = useCallback(() => nextId.current++, []);

  // Initialize agent on mount
  useEffect(() => {
    let cancelled = false;

    createAgent({
      apiKey,
      workspace,
      skillsDir,
    })
      .then((a) => {
        if (!cancelled) setAgent(a);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setInitError(msg);
          log.error(`Failed to initialize agent: ${msg}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey, workspace, skillsDir]);

  // Handle Ctrl+C
  useInput((_input, key) => {
    if (key.ctrl && _input === "c") {
      exit();
    }
  });

  const handleSubmit = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed || !agent || isLoading) return;

      setInput("");
      setIsLoading(true);
      setStreamingText("");
      setActiveToolCall(null);

      // Add user message
      setMessages((prev) => [
        ...prev,
        { id: getId(), role: "user", content: trimmed },
      ]);

      let assistantText = "";

      try {
        for await (const event of agent.chat(trimmed)) {
          switch (event.type) {
            case "text":
              assistantText += event.content;
              setStreamingText(assistantText);
              break;

            case "tool_call":
              // Flush any accumulated text as an assistant message
              if (assistantText.trim()) {
                setMessages((prev) => [
                  ...prev,
                  { id: getId(), role: "assistant", content: assistantText.trim() },
                ]);
                assistantText = "";
                setStreamingText("");
              }
              setActiveToolCall(event.toolName);
              setMessages((prev) => [
                ...prev,
                {
                  id: getId(),
                  role: "tool_call",
                  content: event.content,
                  toolName: event.toolName,
                },
              ]);
              break;

            case "tool_result":
              setActiveToolCall(null);
              setMessages((prev) => [
                ...prev,
                {
                  id: getId(),
                  role: "tool_result",
                  content: event.content,
                  toolName: event.toolName,
                },
              ]);
              break;

            case "error":
              setMessages((prev) => [
                ...prev,
                { id: getId(), role: "error", content: event.content },
              ]);
              break;
          }
        }

        // Flush final assistant text
        if (assistantText.trim()) {
          setMessages((prev) => [
            ...prev,
            { id: getId(), role: "assistant", content: assistantText.trim() },
          ]);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          { id: getId(), role: "error", content: msg },
        ]);
      } finally {
        setIsLoading(false);
        setStreamingText("");
        setActiveToolCall(null);
      }
    },
    [agent, isLoading, getId]
  );

  if (initError) {
    return (
      <Box flexDirection="column" padding={1}>
        <Text bold color="red">
          Failed to initialize ClawBooks agent:
        </Text>
        <Text color="red">{initError}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" height="100%">
      <WelcomeBanner workspacePath={workspace.workspacePath} />

      {/* Message history */}
      <Box flexDirection="column" flexGrow={1}>
        {messages.map((msg) => (
          <MessageView key={msg.id} message={msg} />
        ))}

        {/* Streaming text from current response */}
        {streamingText && (
          <Box paddingX={1}>
            <Text bold color="cyan">
              {"Agent: "}
            </Text>
            <Text>{streamingText}</Text>
          </Box>
        )}

        {/* Active tool call spinner */}
        {activeToolCall && (
          <Box paddingX={1}>
            <Text color="magenta">
              {"  "}
              <Spinner type="dots" />
              {" Running "}
            </Text>
            <Text bold color="magenta">
              {activeToolCall}
            </Text>
            <Text color="magenta">...</Text>
          </Box>
        )}
      </Box>

      {/* Input area */}
      <Box
        borderStyle="single"
        borderColor={isLoading ? "gray" : "green"}
        paddingX={1}
        marginTop={1}
      >
        {!agent ? (
          <Box>
            <Text color="yellow">
              <Spinner type="dots" />
              {" Initializing agent..."}
            </Text>
          </Box>
        ) : isLoading ? (
          <Box>
            <Text dimColor>
              <Spinner type="dots" />
              {" Thinking..."}
            </Text>
          </Box>
        ) : (
          <Box>
            <Text bold color="green">
              {"› "}
            </Text>
            <TextInput
              value={input}
              onChange={setInput}
              onSubmit={handleSubmit}
              placeholder="Ask your AI accountant..."
            />
          </Box>
        )}
      </Box>
    </Box>
  );
}

// ── Entry point ─────────────────────────────────────────────────────────────

export function renderApp(props: AppProps): void {
  const instance = inkRender(<ChatApp {...props} />);

  // Graceful shutdown
  process.on("SIGINT", () => {
    instance.unmount();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    instance.unmount();
    process.exit(0);
  });

  instance.waitUntilExit().then(() => {
    process.exit(0);
  });
}
