import {
  FileText,
  Receipt,
  Landmark,
  ArrowRightLeft,
  BarChart3,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  transactions: ArrowRightLeft,
  invoices: FileText,
  receipts: Receipt,
  connections: Landmark,
  reports: BarChart3,
};

interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  const Icon = icon ? ICONS[icon] ?? FileText : FileText;

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface/50 px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-surface-hover">
        <Icon className="h-6 w-6 text-text-muted" />
      </div>
      <h3 className="text-sm font-medium text-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-text-muted">{description}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
