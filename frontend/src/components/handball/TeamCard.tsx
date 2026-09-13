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
      className={`p-4 transition-transform ${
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
      <div className="flex items-center gap-3">
        <TeamCrest
          nombre={equipo.nombre}
          logoUrl={equipo.logo_url}
          color={equipo.color}
          size="lg"
        />
        <div className="min-w-0">
          <h3 className="heading text-xl leading-tight text-navy">
            {equipo.nombre}
          </h3>
          {mostrarContexto && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone="gold">{CATEGORIA_LABEL[equipo.categoria]}</Badge>
              {equipo.grupo && <Badge tone="neutral">Grupo {equipo.grupo}</Badge>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
