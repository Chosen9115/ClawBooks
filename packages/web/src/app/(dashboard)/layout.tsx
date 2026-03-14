"use client";

import { useEffect } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { ChatPanel } from "@/components/layout/chat-panel";
import { useUIStore } from "@/lib/ui-store";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hydrate = useUIStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">{children}</div>
      <ChatPanel />
    </div>
  );
}
