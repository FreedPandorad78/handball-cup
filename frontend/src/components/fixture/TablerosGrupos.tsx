import { useState } from "react";
import type { EquipoFixture } from "../../api/fixtureApi";
import { TeamCrest } from "../handball/TeamCrest";

/**
 * Los grupos de una categoría como tableros: se ven de un vistazo y se arman
 * tocando. Toca un equipo y luego el grupo al que va. `sorteo` cambia en cada
 * sorteo para repetir la animación de los equipos «cayendo» en su grupo.
 */
export function TablerosGrupos({
  equipos,
  grupos,
  letras,
  sorteo,
  onCambio,
}: {
  equipos: EquipoFixture[];
  grupos: Record<number, string>;
  letras: string[];
  sorteo: number;
  onCambio: (grupos: Record<number, string>) => void;
}) {
  const [elegido, setElegido] = useState<number | null>(null);
  const nombre = (id: number) => equipos.find((e) => e.id === id)?.nombre ?? "";

  const mover = (letra: string) => {
    if (elegido === null) return;
    if (grupos[elegido] !== letra) onCambio({ ...grupos, [elegido]: letra });
    setElegido(null);
  };

  // Orden del sorteo: el retraso de la animación sigue el reparto A, B, A, B…
  let orden = 0;

  return (
    <div className="space-y-2">
      <p className="text-xs text-navy/60" aria-live="polite">
        {elegido === null
          ? "Toca un equipo y luego el grupo al que va."
          : `Ahora toca el grupo al que va ${nombre(elegido)}.`}
      </p>
      <div className={`grid gap-3 ${letras.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"} grid-cols-1`}>
        {letras.map((letra) => {
          const delGrupo = equipos.filter((e) => grupos[e.id] === letra);
          const destino = elegido !== null && grupos[elegido] !== letra;
          return (
            <section
              key={letra}
              aria-label={`Grupo ${letra}`}
              onClick={() => destino && mover(letra)}
              className={`rounded-xl border-2 p-3 transition-colors ${
                destino ? "cursor-pointer border-dashed border-gold bg-gold/10 hover:bg-gold/20" : "border-navy/10 bg-white"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <h4 className="heading text-xl text-navy">Grupo {letra}</h4>
                <span className="text-xs text-navy/50">
                  {delGrupo.length === 1 ? "1 equipo" : `${delGrupo.length} equipos`}
                </span>
              </div>
              {destino && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    mover(letra);
                  }}
                  className="mb-2 w-full rounded-lg bg-gold px-3 py-2 text-sm font-semibold text-navy"
                >
                  Mover aquí
                </button>
              )}
              <ul className="space-y-1.5">
                {delGrupo.map((e) => {
                  const activo = elegido === e.id;
                  const retraso = orden++ * 70;
                  return (
                    <li key={`${sorteo}-${e.id}`} className="sorteo-item" style={{ animationDelay: `${retraso}ms` }}>
                      <button
                        type="button"
                        aria-pressed={activo}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setElegido(activo ? null : e.id);
                        }}
                        className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition-colors ${
                          activo ? "border-navy bg-navy text-cream" : "border-navy/10 bg-cream/60 text-navy hover:border-navy/30"
                        }`}
                      >
                        <TeamCrest nombre={e.nombre} size="sm" />
                        <span translate="no" className="min-w-0 flex-1 break-words font-medium">
                          {e.nombre}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {delGrupo.length === 0 && <li className="py-2 text-center text-xs text-navy/40">Vacío</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
