import type { ReactNode } from "react";

export function SectionTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 className="heading text-2xl text-navy sm:text-3xl">{children}</h2>
      {action}
    </div>
  );
}
