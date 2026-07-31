import { iniciales } from "../../lib/format";

/** Muestra el logo del equipo o un fallback con iniciales sobre navy. */
export function TeamCrest({
  nombre,
  logoUrl,
  size = "md",
}: {
  nombre: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg" ? "h-16 w-16" : size === "sm" ? "h-8 w-8" : "h-12 w-12";

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo de ${nombre}`}
        className={`${dim} shrink-0 rounded-full border border-navy/10 bg-white object-contain`}
      />
    );
  }

  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-navy font-display text-cream`}
      aria-hidden="true"
    >
      {iniciales(nombre)}
    </div>
  );
}
