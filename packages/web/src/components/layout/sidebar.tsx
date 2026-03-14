"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUIStore } from "@/lib/ui-store";
import {
  LayoutDashboard,
  ArrowRightLeft,
  Wallet,
  Landmark,
  CheckSquare,
  TrendingUp,
  Scale,
  ArrowDownUp,
  PieChart,
  FileText,
  Receipt,
  Calculator,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/transactions", label: "Transactions", icon: ArrowRightLeft },
      { href: "/accounts", label: "Accounts", icon: Wallet },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/bank-connections", label: "Bank Sync", icon: Landmark },
      { href: "/reconciliation", label: "Reconciliation", icon: CheckSquare },
      { href: "/invoices", label: "Invoices", icon: FileText },
      { href: "/receipts", label: "Receipts", icon: Receipt },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/reports/pnl", label: "Profit & Loss", icon: TrendingUp },
      { href: "/reports/balance-sheet", label: "Balance Sheet", icon: Scale },
      { href: "/reports/cash-flow", label: "Cash Flow", icon: ArrowDownUp },
      { href: "/reports/spending", label: "Spending", icon: PieChart },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/tax", label: "Tax", icon: Calculator },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const mobileSidebarOpen = useUIStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUIStore((s) => s.setMobileSidebarOpen);
  const toggleChat = useUIStore((s) => s.toggleChat);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="flex h-14 items-center justify-between border-b border-border px-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">
            CB
          </span>
          {!collapsed && (
            <span className="text-sm font-semibold text-text">ClawBooks</span>
          )}
        </Link>
        {/* Desktop collapse toggle */}
        <button
          onClick={toggleSidebar}
          className="hidden text-text-muted transition-colors hover:text-text lg:block"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
        {/* Mobile close */}
        <button
          onClick={() => setMobileSidebarOpen(false)}
          className="text-text-muted transition-colors hover:text-text lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            {!collapsed && (
              <p className="mb-1 px-3 text-[11px] font-medium text-text-muted">
                {group.label}
              </p>
            )}
            {collapsed && <div className="mb-1 border-t border-border" />}
            {group.items.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`mb-0.5 flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? "bg-accent/10 text-accent font-medium"
                      : "text-text-secondary hover:bg-surface-hover hover:text-text"
                  } ${collapsed ? "justify-center" : ""}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* AI Chat shortcut + footer */}
      <div className="border-t border-border p-2">
        <button
          onClick={toggleChat}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          title={collapsed ? "Ask AI" : undefined}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Ask AI</span>}
          {!collapsed && (
            <kbd className="ml-auto rounded border border-border px-1.5 py-0.5 text-[10px] text-text-muted">
              ⌘K
            </kbd>
          )}
        </button>
      </div>
      {!collapsed && (
        <div className="border-t border-border px-4 py-2">
          <p className="text-[11px] text-text-muted">ClawBooks v0.1.0</p>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Mobile overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Mobile sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col bg-surface transition-transform duration-200 lg:hidden ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-border bg-surface transition-all duration-200 ${
          collapsed ? "w-16" : "w-56"
        }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
