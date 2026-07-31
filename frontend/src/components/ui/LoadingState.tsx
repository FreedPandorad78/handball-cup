export function LoadingState({ label = "Cargando…" }: { label?: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-12 text-navy/60"
      role="status"
      aria-live="polite"
    >
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
