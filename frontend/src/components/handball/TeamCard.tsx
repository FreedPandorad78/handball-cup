import type { Equipo } from "../../api/types";
import { CATEGORIA_LABEL } from "../../api/types";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { TeamCrest } from "./TeamCrest";

export function TeamCard({
  equipo,
  onSelect,
  selected = false,
}: {
  equipo: Equipo;
  onSelect?: (equipo: Equipo) => void;
  selected?: boolean;
}) {
  return (
    <Card
      className={`cursor-pointer p-4 transition-transform hover:-translate-y-0.5 ${
        selected ? "ring-2 ring-gold" : ""
      }`}
      onClick={() => onSelect?.(equipo)}
    >
      <div className="flex items-center gap-3">
        <TeamCrest nombre={equipo.nombre} logoUrl={equipo.logo_url} size="lg" />
        <div className="min-w-0">
          <h3 className="heading text-xl leading-tight text-navy">
            {equipo.nombre}
          </h3>
          <div className="mt-1">
            <Badge tone="gold">{CATEGORIA_LABEL[equipo.categoria]}</Badge>
          </div>
        </div>
      </div>
    </Card>
  );
}
