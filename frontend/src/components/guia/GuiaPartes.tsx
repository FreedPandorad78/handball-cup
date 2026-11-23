import { useState, type ReactNode } from "react";
import { Card } from "../ui/Card";

/**
 * Piezas comunes de las guías (planillero, entrenador y organizador): así las
 * tres se leen y se ven igual.
 */

export function Paso({
  numero,
  titulo,
  children,
}: {
  numero: number;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-cream">
        {numero}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="font-bold text-navy">{titulo}</h3>
        <div className="mt-1 space-y-1.5 text-sm text-navy/70">{children}</div>
      </div>
    </li>
  );
}

export function Seccion({
  eyebrow,
  titulo,
  children,
}: {
  eyebrow: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section>
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-dark">
        {eyebrow}
      </p>
      <h2 className="heading mt-1 text-2xl text-navy sm:text-3xl">{titulo}</h2>
      <Card className="mt-3 p-4 sm:p-5">{children}</Card>
    </section>
  );
}

export function Faq({ pregunta, children }: { pregunta: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="border-b border-navy/10 last:border-0">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <span className="text-sm font-semibold text-navy">{pregunta}</span>
        <span
          className={`shrink-0 text-navy/40 transition-transform ${abierto ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
      {abierto && (
        <div className="pb-3 text-sm text-navy/70">{children}</div>
      )}
    </div>
  );
}

export const Tecla = ({ children }: { children: ReactNode }) => (
  <span className="rounded-md bg-navy/10 px-1.5 py-0.5 font-semibold text-navy">
    {children}
  </span>
);
