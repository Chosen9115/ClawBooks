import { create } from "zustand";

export interface ToolCallBlock {
  name: string;
  input: string;
  result?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallBlock[];
}

interface ChatState {
  messages: ChatMessage[];
  isStreaming: boolean;
  addMessage: (msg: ChatMessage) => void;
  updateLastMessage: (content: string) => void;
  appendToLastMessage: (text: string) => void;
  addToolCallToLastMessage: (name: string, input: string) => void;
  setToolResultOnLastMessage: (name: string, result: string) => void;
  setStreaming: (streaming: boolean) => void;
  clearMessages: () => void;
  hydrate: () => void;
}

const STORAGE_KEY = "clawbooks-chat";

function persist(messages: ChatMessage[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  isStreaming: false,

  hydrate: () => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const messages = JSON.parse(raw) as ChatMessage[];
        set({ messages });
      }
    } catch {
      // Ignore parse errors
    }
  },

  addMessage: (msg) =>
    set((state) => {
      const messages = [...state.messages, msg];
      persist(messages);
      return { messages };
    }),

  updateLastMessage: (content) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last) {
        msgs[msgs.length - 1] = { ...last, content };
      }
      persist(msgs);
      return { messages: msgs };
    }),

  appendToLastMessage: (text) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last) {
        msgs[msgs.length - 1] = { ...last, content: last.content + text };
      }
      // Persist on every append would be too frequent — persist after streaming ends
      return { messages: msgs };
    }),

  addToolCallToLastMessage: (name, input) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last) {
        const toolCalls = [...(last.toolCalls ?? []), { name, input }];
        msgs[msgs.length - 1] = { ...last, toolCalls };
      }
      return { messages: msgs };
    }),

  setToolResultOnLastMessage: (name, result) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last?.toolCalls) {
        const toolCalls = [...last.toolCalls];
        for (let i = toolCalls.length - 1; i >= 0; i--) {
          if (toolCalls[i].name === name && !toolCalls[i].result) {
            toolCalls[i] = { ...toolCalls[i], result };
            break;
          }
        }
        msgs[msgs.length - 1] = { ...last, toolCalls };
      }
      return { messages: msgs };
    }),

  setStreaming: (streaming) => {
    set({ isStreaming: streaming });
    // Persist when streaming ends (batch save)
    if (!streaming) {
      persist(get().messages);
    }
  },

  clearMessages: () => {
    sessionStorage.removeItem(STORAGE_KEY);
    set({ messages: [] });
  },
}));
