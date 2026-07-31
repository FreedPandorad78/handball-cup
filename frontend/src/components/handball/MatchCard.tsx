import { Link } from "react-router-dom";
import type { Partido } from "../../api/types";
import { CATEGORIA_LABEL } from "../../api/types";
import { formatFecha } from "../../lib/format";
import { Card } from "../ui/Card";
import { EstadoBadge } from "../ui/Badge";
import { TeamCrest } from "./TeamCrest";

function nombreEquipo(p: Partido, lado: "local" | "visitante") {
  const equipo = lado === "local" ? p.equipo_local : p.equipo_visitante;
  return equipo?.nombre ?? `Equipo #${p[`equipo_${lado}_id`]}`;
}

export function MatchCard({
  partido,
  highlight = false,
}: {
  partido: Partido;
  highlight?: boolean;
}) {
  const mostrarMarcador = partido.estado !== "PROGRAMADO";

  return (
    <Card
      className={`overflow-hidden ${highlight ? "ring-2 ring-gold" : ""}`}
    >
      <div className="flex items-center justify-between border-b border-navy/5 bg-cream/60 px-4 py-2 text-xs text-navy/60">
        <span className="font-semibold uppercase tracking-wide">
          {CATEGORIA_LABEL[partido.categoria]}
          {partido.fase ? ` · ${partido.fase}` : ""}
        </span>
        <EstadoBadge estado={partido.estado} />
      </div>

      <div className="flex items-center gap-3 px-4 py-4">
        <div className="flex flex-1 flex-col items-center gap-2 text-center">
          <TeamCrest
            nombre={nombreEquipo(partido, "local")}
            logoUrl={partido.equipo_local?.logo_url}
          />
          <span className="text-sm font-semibold leading-tight text-navy">
            {nombreEquipo(partido, "local")}
          </span>
        </div>

        <div className="flex flex-col items-center px-2">
          {mostrarMarcador ? (
            <span className="heading text-3xl text-navy">
              {partido.goles_local}
              <span className="mx-1 text-navy/30">:</span>
              {partido.goles_visitante}
            </span>
          ) : (
            <span className="heading text-2xl text-navy/40">VS</span>
          )}
          <span className="mt-1 text-xs text-navy/60">
            {formatFecha(partido.fecha)} · {partido.hora}
          </span>
          {partido.cancha && (
            <span className="text-xs text-navy/40">{partido.cancha}</span>
          )}
        </div>

        <div className="flex flex-1 flex-col items-center gap-2 text-center">
          <TeamCrest
            nombre={nombreEquipo(partido, "visitante")}
            logoUrl={partido.equipo_visitante?.logo_url}
          />
          <span className="text-sm font-semibold leading-tight text-navy">
            {nombreEquipo(partido, "visitante")}
          </span>
        </div>
      </div>

      {partido.estado !== "PROGRAMADO" && (
        <Link
          to={`/fixture?partido=${partido.id}`}
          className="block border-t border-navy/5 py-2 text-center text-xs font-semibold uppercase tracking-wide text-gold-dark hover:bg-cream/60"
        >
          Ver detalle
        </Link>
      )}
    </Card>
  );
}
