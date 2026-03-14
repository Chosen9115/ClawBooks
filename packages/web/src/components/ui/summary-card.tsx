interface SummaryCardProps {
  title: string;
  value: string;
  subtitle?: string;
  accent?: "accent" | "success" | "warning" | "danger" | "info";
}

const accentBorder: Record<string, string> = {
  accent: "border-l-accent/50",
  success: "border-l-success/50",
  warning: "border-l-warning/50",
  danger: "border-l-danger/50",
  info: "border-l-info/50",
};

export function SummaryCard({
  title,
  value,
  subtitle,
  accent = "accent",
}: SummaryCardProps) {
  return (
    <div
      className={`rounded-lg border border-border border-l-4 bg-surface p-5 ${accentBorder[accent]}`}
    >
      <p className="text-sm text-text-secondary">{title}</p>
      <p className="mt-1 text-2xl font-bold text-text">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-text-muted">{subtitle}</p>}
    </div>
  );
}
