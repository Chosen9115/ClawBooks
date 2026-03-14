import { create } from "zustand";

interface UIState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  chatOpen: boolean;
  chatContext: string;
  _hydrated: boolean;

  hydrate: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleChat: () => void;
  setChatOpen: (open: boolean) => void;
  setChatContext: (context: string) => void;
}

export const useUIStore = create<UIState>((set) => ({
  // Always start false to match SSR — hydrate on client mount
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  chatOpen: false,
  chatContext: "",
  _hydrated: false,

  hydrate: () =>
    set({
      sidebarCollapsed:
        typeof window !== "undefined"
          ? localStorage.getItem("cb-sidebar-collapsed") === "true"
          : false,
      _hydrated: true,
    }),

  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      localStorage.setItem("cb-sidebar-collapsed", String(next));
      return { sidebarCollapsed: next };
    }),

  setSidebarCollapsed: (collapsed) => {
    localStorage.setItem("cb-sidebar-collapsed", String(collapsed));
    set({ sidebarCollapsed: collapsed });
  },

  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  toggleChat: () => set((state) => ({ chatOpen: !state.chatOpen })),
  setChatOpen: (open) => set({ chatOpen: open }),
  setChatContext: (context) => set({ chatContext: context }),
}));
