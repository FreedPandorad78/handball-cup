import type { ReactNode } from "react";
import type { EstadoPartido } from "../../api/types";

type Tone = "neutral" | "gold" | "live" | "muted";

const TONES: Record<Tone, string> = {
  neutral: "bg-navy/10 text-navy",
  gold: "bg-gold/20 text-gold-dark",
  live: "bg-red-100 text-red-700",
  muted: "bg-navy/5 text-navy/60",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

const ESTADO_TONE: Record<EstadoPartido, Tone> = {
  PROGRAMADO: "muted",
  EN_CURSO: "live",
  FINALIZADO: "neutral",
};

export function EstadoBadge({ estado }: { estado: EstadoPartido }) {
  const label = estado === "EN_CURSO" ? "En vivo" : estado.toLowerCase();
  return (
    <Badge tone={ESTADO_TONE[estado]}>
      {estado === "EN_CURSO" && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" />
      )}
      {label}
    </Badge>
  );
}
