import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";

type MessageParam = Anthropic.MessageParam;

export type Message = {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
};

type SessionData = {
  id: string;
  startedAt: string;
  messages: Message[];
};

export type ConversationContext = {
  /** Add a message to the current session. */
  addMessage(role: "user" | "assistant", content: string): void;

  /** Get all messages in the current session. */
  getMessages(): Message[];

  /**
   * Get messages formatted for the Claude API.
   * Only includes user/assistant text messages (not tool results).
   */
  getApiMessages(): MessageParam[];

  /** Save the current session to disk. */
  save(): Promise<void>;

  /** Load the most recent previous session from disk. */
  loadPreviousSession(): Promise<void>;

  /** The session ID (timestamp-based). */
  readonly sessionId: string;
};

function historyDir(workspacePath: string): string {
  return join(workspacePath, ".clawbooks", "history");
}

function generateSessionId(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

/**
 * Create a conversation context that persists to .clawbooks/history/.
 * Each session is saved as a JSON file named by timestamp.
 */
export function createContext(workspacePath: string): ConversationContext {
  const sessionId = generateSessionId();
  const messages: Message[] = [];
  const dir = historyDir(workspacePath);

  function addMessage(role: "user" | "assistant", content: string): void {
    messages.push({
      role,
      content,
      timestamp: new Date().toISOString(),
    });
  }

  function getMessages(): Message[] {
    return [...messages];
  }

  function getApiMessages(): MessageParam[] {
    return messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));
  }

  async function save(): Promise<void> {
    await mkdir(dir, { recursive: true });

    const session: SessionData = {
      id: sessionId,
      startedAt: messages[0]?.timestamp ?? new Date().toISOString(),
      messages,
    };

    const filePath = join(dir, `${sessionId}.json`);
    await writeFile(filePath, JSON.stringify(session, null, 2), "utf-8");
  }

  async function loadPreviousSession(): Promise<void> {
    let files: string[];
    try {
      files = await readdir(dir);
    } catch {
      // No history directory yet — nothing to load
      return;
    }

    // Filter to JSON files and sort by name (timestamp) descending
    const jsonFiles = files
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();

    if (jsonFiles.length === 0) {
      return;
    }

    const latestFile = jsonFiles[0];
    const raw = await readFile(join(dir, latestFile), "utf-8");

    let session: SessionData;
    try {
      session = JSON.parse(raw) as SessionData;
    } catch {
      return;
    }

    // Replace current messages with the loaded session
    messages.length = 0;
    for (const msg of session.messages) {
      messages.push(msg);
    }
  }

  return {
    addMessage,
    getMessages,
    getApiMessages,
    save,
    loadPreviousSession,
    get sessionId() {
      return sessionId;
    },
  };
}
