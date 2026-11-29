import { inicialesEquipo, textoSobre } from "../../lib/format";

/**
 * Logo del equipo, o un escudo de respaldo con sus iniciales.
 *
 * El respaldo usa el color que el backend ya asigna a cada equipo
 * (`Equipo.color`, paleta estable por id). Antes todos los escudos eran del
 * mismo navy, así que en un mismo grupo aparecían tres círculos idénticos para
 * tres equipos distintos. Con color propio + tres letras se distinguen de un
 * vistazo aunque ninguno tenga logo cargado.
 */
export function TeamCrest({
  nombre,
  logoUrl,
  color,
  size = "md",
}: {
  nombre: string;
  logoUrl?: string | null;
  /** Color del equipo (`equipo.color`). Sin él cae al navy de siempre. */
  color?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg" ? "h-16 w-16" : size === "sm" ? "h-8 w-8" : "h-12 w-12";
  const texto =
    size === "lg" ? "text-base" : size === "sm" ? "text-[10px]" : "text-xs";

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo de ${nombre}`}
        className={`${dim} shrink-0 rounded-full border border-navy/10 bg-white object-contain`}
      />
    );
  }

  const fondo = color || "#0f1923";

  return (
    <div
      className={`${dim} ${texto} flex shrink-0 items-center justify-center rounded-full font-display tracking-wide ring-1 ring-inset ring-black/10`}
      style={{ backgroundColor: fondo, color: textoSobre(fondo) }}
      // El nombre del equipo siempre está escrito al lado; el escudo es decorativo.
      aria-hidden="true"
      // Son siglas: el traductor las volvía palabras («JV» → «Joint Venture»).
      translate="no"
    >
      {inicialesEquipo(nombre)}
    </div>
  );
}
