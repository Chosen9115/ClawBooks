export function FlagBadge({ flag }: { flag?: string }) {
  const f = flag ?? "*";

  if (f === "*") {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-badge-green text-xs text-badge-green-text">
        *
      </span>
    );
  }

  if (f === "!") {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-badge-yellow text-xs text-badge-yellow-text">
        !
      </span>
    );
  }

  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-badge-blue text-xs text-badge-blue-text">
      {f}
    </span>
  );
}
