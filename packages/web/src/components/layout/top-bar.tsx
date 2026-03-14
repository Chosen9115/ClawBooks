"use client";

import { useUIStore } from "@/lib/ui-store";
import { Menu, Sparkles } from "lucide-react";

export function TopBar({ title }: { title: string }) {
  const chatOpen = useUIStore((s) => s.chatOpen);
  const toggleChat = useUIStore((s) => s.toggleChat);
  const setMobileSidebarOpen = useUIStore((s) => s.setMobileSidebarOpen);

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:px-6">
      <div className="flex items-center gap-3">
        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileSidebarOpen(true)}
          className="text-text-secondary transition-colors hover:text-text lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-semibold text-text">{title}</h1>
      </div>

      <button
        onClick={toggleChat}
        className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          chatOpen
            ? "bg-accent text-white"
            : "bg-accent/10 text-accent hover:bg-accent/20"
        }`}
        aria-label="Toggle AI chat"
      >
        <Sparkles className="h-4 w-4" />
        <span className="hidden sm:inline">Ask AI</span>
      </button>
    </header>
  );
}
