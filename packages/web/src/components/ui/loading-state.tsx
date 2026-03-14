interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      {message && (
        <p className="mt-3 text-sm text-text-muted">{message}</p>
      )}
    </div>
  );
}
