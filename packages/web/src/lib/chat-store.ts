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
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  isStreaming: false,

  addMessage: (msg) =>
    set((state) => ({ messages: [...state.messages, msg] })),

  updateLastMessage: (content) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last) {
        msgs[msgs.length - 1] = { ...last, content };
      }
      return { messages: msgs };
    }),

  appendToLastMessage: (text) =>
    set((state) => {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last) {
        msgs[msgs.length - 1] = { ...last, content: last.content + text };
      }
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
        // Find the last tool call with this name that has no result yet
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

  setStreaming: (streaming) => set({ isStreaming: streaming }),

  clearMessages: () => set({ messages: [] }),
}));
