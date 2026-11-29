import type { EstadoInscripcion } from "../../api/inscripcionesApi";
import { ESTADO_INSCRIPCION } from "../../lib/inscripcion";

export function EstadoInscripcionBadge({ estado }: { estado: EstadoInscripcion }) {
  const { label, clase } = ESTADO_INSCRIPCION[estado];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-semibold ${clase}`}>
      {label}
    </span>
  );
}
