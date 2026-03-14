export function AmountCell({
  amount,
  currency,
}: {
  amount?: number;
  currency?: string;
}) {
  if (amount === undefined || amount === null) {
    return <span className="text-text-muted">&mdash;</span>;
  }

  const isNegative = amount < 0;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));

  return (
    <span
      className={`font-mono ${isNegative ? "text-danger" : "text-success"}`}
    >
      {isNegative ? "-" : ""}
      {formatted} {currency ?? ""}
    </span>
  );
}
