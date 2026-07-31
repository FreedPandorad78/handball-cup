import type { ReactNode } from "react";

export function EmptyState({
  title = "Nada por aquí todavía",
  message,
  action,
}: {
  title?: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-navy/15 bg-white/50 px-6 py-12 text-center">
      <p className="heading text-xl text-navy/70">{title}</p>
      {message && <p className="mt-1 text-sm text-navy/50">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
