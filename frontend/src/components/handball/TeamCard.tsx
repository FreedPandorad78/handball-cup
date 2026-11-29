import type { Equipo } from "../../api/types";
import { CATEGORIA_LABEL } from "../../api/types";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { TeamCrest } from "./TeamCrest";

export function TeamCard({
  equipo,
  onSelect,
  selected = false,
  mostrarContexto = true,
}: {
  equipo: Equipo;
  onSelect?: (equipo: Equipo) => void;
  selected?: boolean;
  /**
   * Muestra los badges de categoría y grupo. Se apaga cuando la lista ya está
   * agrupada por esos dos criterios: repetirlos en cada tarjeta ocupaba más
   * espacio que el propio nombre del equipo, que es lo único que distingue una
   * tarjeta de la siguiente.
   */
  mostrarContexto?: boolean;
}) {
  const interactivo = Boolean(onSelect);
  return (
    <Card
      className={`h-full p-3 transition-transform sm:p-4 ${
        interactivo ? "cursor-pointer hover:-translate-y-0.5" : ""
      } ${selected ? "ring-2 ring-gold" : ""}`}
      onClick={() => onSelect?.(equipo)}
      role={interactivo ? "button" : undefined}
      tabIndex={interactivo ? 0 : undefined}
      aria-label={interactivo ? `Ver plantel de ${equipo.nombre}` : undefined}
      onKeyDown={(e) => {
        if (interactivo && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect?.(equipo);
        }
      }}
    >
      {/* En el celular va en columna (escudo arriba) para que entren dos por
          fila: de a una, 51 equipos eran pantallas y pantallas de scroll. */}
      <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-3 sm:text-left">
        <TeamCrest
          nombre={equipo.nombre}
          logoUrl={equipo.logo_url}
          color={equipo.color}
          size="lg"
        />
        <div className="min-w-0 max-w-full">
          <h3 translate="no" className="heading break-words text-lg leading-tight text-navy sm:text-xl">
            {equipo.nombre}
          </h3>
          {mostrarContexto && (
            <div className="mt-1 flex flex-wrap justify-center gap-1.5 sm:justify-start">
              <Badge tone="gold">{CATEGORIA_LABEL[equipo.categoria]}</Badge>
              {equipo.grupo && <Badge tone="neutral">Grupo {equipo.grupo}</Badge>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
