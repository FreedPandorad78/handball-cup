import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../../api/client";
import { partidosApi } from "../../api/partidosApi";
import type { EstadoVerificacion, Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { FilterPills } from "../../components/ui/FilterPills";
import { LoadingState } from "../../components/ui/LoadingState";
import { useDialogo } from "../../components/ui/useDialogo";
import { categoriaLabel } from "../../lib/categories";
import { faseLabel } from "../../lib/fases";
import { formatFechaLarga, formatFechaSinAnio, hoyLocal } from "../../lib/format";
import { textoSerie7m } from "../../lib/serie7m";

/**
 * Verificación de actas (rol Estadísticas): se compara cada acta digital con
 * la planilla física. Si coincide se marca «Verificada»; si no, se anota qué
 * no coincide y se reabre el acta para corregirla en la misma planilla.
 */

type Estado = EstadoVerificacion | "EN_CORRECCION";

const ETIQUETA: Record<Estado, string> = {
  PENDIENTE: "Pendiente",
  VERIFICADA: "Verificada",
  CON_DIFERENCIAS: "Con diferencias",
  EN_CORRECCION: "En corrección",
};

const ESTILO: Record<Estado, string> = {
  PENDIENTE: "bg-navy/10 text-navy",
  VERIFICADA: "bg-emerald-100 text-emerald-800",
  CON_DIFERENCIAS: "bg-red-100 text-red-700",
  EN_CORRECCION: "bg-gold/25 text-gold-dark",
};

export function estadoDe(p: Partido): Estado {
  if (p.estado === "EN_CURSO") return "EN_CORRECCION";
  return p.verificacion?.estado ?? "PENDIENTE";
}

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }) : "";

export function VerificacionPage({ base }: { base: "/reportes" | "/admin" }) {
  const navigate = useNavigate();
  const { role } = useAuth();
  // Reabrir es del ADMIN y de Estadísticas (el organizador no reabre actas).
  const puedeReabrir = role === "ADMIN" || role === "ESTADISTICAS";
  const { data, loading, error, reload } = useAsync(() => partidosApi.paraVerificar(), []);
  const { dialogo, confirmar, pedirTexto } = useDialogo();
  const [fecha, setFecha] = useState<string>("");
  const [filtro, setFiltro] = useState<Estado | "">("");
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [aviso, setAviso] = useState<{ tono: "ok" | "err"; texto: string } | null>(null);

  const fechas = useMemo(() => Array.from(new Set((data ?? []).map((p) => p.fecha))).sort(), [data]);
  // Por defecto, hoy si hay actas de hoy; si no, todas.
  const fechaActiva = fecha || (fechas.includes(hoyLocal()) ? hoyLocal() : "todas");

  const delDia = (data ?? []).filter((p) => fechaActiva === "todas" || p.fecha === fechaActiva);
  const conteo = (e: Estado) => delDia.filter((p) => estadoDe(p) === e).length;
  // Primero lo que necesita atención.
  const prioridad: Record<Estado, number> = { CON_DIFERENCIAS: 0, EN_CORRECCION: 1, PENDIENTE: 2, VERIFICADA: 3 };
  const lista = delDia
    .filter((p) => !filtro || estadoDe(p) === filtro)
    .sort((a, b) => prioridad[estadoDe(a)] - prioridad[estadoDe(b)] || a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));

  const ejecutar = async (id: number, accion: () => Promise<unknown>, ok: string) => {
    setOcupado(id);
    setAviso(null);
    try {
      await accion();
      setAviso({ tono: "ok", texto: ok });
      reload();
    } catch (err) {
      setAviso({ tono: "err", texto: getErrorMessage(err) });
    } finally {
      setOcupado(null);
    }
  };

  const coincide = (p: Partido) =>
    ejecutar(p.id, () => partidosApi.verificar(p.id, "VERIFICADA"), "Acta verificada");

  const noCoincide = async (p: Partido) => {
    const nota = await pedirTexto({
      titulo: "No coincide con la planilla física",
      mensaje: "Anota qué está distinto. Queda a la vista hasta que alguien corrija el acta.",
      label: "Qué no coincide",
      placeholder: "Ej: el gol del minuto 12 fue del #9, no del #7",
      requerido: true,
      confirmar: "Guardar",
      tono: "secondary",
    });
    if (!nota) return;
    await ejecutar(p.id, () => partidosApi.verificar(p.id, "CON_DIFERENCIAS", nota), "Diferencia anotada");
  };

  const deshacer = async (p: Partido) => {
    if (!(await confirmar({ titulo: "Volver a pendiente", mensaje: "El acta queda otra vez sin verificar.", confirmar: "Volver a pendiente" })))
      return;
    await ejecutar(p.id, () => partidosApi.verificar(p.id, "PENDIENTE"), "El acta quedó pendiente");
  };

  const corregir = async (p: Partido) => {
    const motivo = await pedirTexto({
      titulo: "Reabrir el acta para corregirla",
      mensaje: (
        <div className="space-y-2">
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-900">
            <strong>Precaución:</strong> vas a cambiar un acta oficial. Lo que corrijas
            modifica el resultado, los goleadores y la tabla de posiciones. Corrige solo lo
            que no coincide con la planilla física.
          </p>
          <p>
            Mientras la corriges, el partido deja de verse como terminado. Al terminar,
            vuelve a <strong>finalizarlo</strong>. El motivo queda en las observaciones del acta.
          </p>
        </div>
      ),
      label: "Motivo",
      placeholder: p.verificacion?.nota ?? "Ej: gol mal asignado en el minuto 24",
      requerido: true,
      confirmar: "Reabrir y corregir",
      tono: "secondary",
    });
    if (!motivo) return;
    setOcupado(p.id);
    try {
      await partidosApi.reabrir(p.id, motivo);
      navigate(`${base}/planilla?partido=${p.id}`);
    } catch (err) {
      setAviso({ tono: "err", texto: getErrorMessage(err) });
      setOcupado(null);
    }
  };

  if (loading) return <LoadingState label="Cargando actas…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="heading text-4xl text-navy">Verificación de actas</h1>
        <p className="mt-1 text-sm text-navy/70">
          Abre el acta digital, compárala con la planilla física (goles por jugador, sanciones,
          tiempos muertos, marcador y MVP) y marca si coincide. Si no, reábrela y corrígela.
        </p>
      </div>

      {(data ?? []).length === 0 ? (
        <Card className="p-6 text-center text-sm text-navy/60">
          Todavía no hay actas cerradas. Aparecen aquí apenas termina cada partido.
        </Card>
      ) : (
        <>
          <Card className="space-y-3 p-4">
            <FilterPills
              label="Día"
              value={fechaActiva}
              onChange={(v) => setFecha(v || "todas")}
              options={[
                ...fechas.map((f) => ({ value: f, label: formatFechaSinAnio(f) })),
                { value: "todas", label: "Todos" },
              ]}
            />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["PENDIENTE", "CON_DIFERENCIAS", "EN_CORRECCION", "VERIFICADA"] as Estado[]).map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setFiltro(filtro === e ? "" : e)}
                  aria-pressed={filtro === e}
                  className={`rounded-xl border-2 px-3 py-2 text-left transition-colors ${
                    filtro === e ? "border-navy bg-navy/5" : "border-transparent bg-cream/60 hover:bg-navy/5"
                  }`}
                >
                  <span className="heading block text-3xl leading-none text-navy">{conteo(e)}</span>
                  <span className="text-xs font-semibold text-navy/70">{ETIQUETA[e]}</span>
                </button>
              ))}
            </div>
          </Card>

          {aviso && (
            <p
              role="status"
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                aviso.tono === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
              }`}
            >
              {aviso.texto}
            </p>
          )}

          {lista.length === 0 ? (
            <p className="py-6 text-center text-sm text-navy/60">
              {filtro ? `Nada en «${ETIQUETA[filtro]}».` : "No hay actas cerradas este día."}
            </p>
          ) : (
            <ul className="space-y-3">
              {lista.map((p) => (
                <li key={p.id}>
                  <TarjetaActa
                    partido={p}
                    base={base}
                    ocupado={ocupado === p.id}
                    puedeReabrir={puedeReabrir}
                    onCoincide={() => coincide(p)}
                    onNoCoincide={() => noCoincide(p)}
                    onDeshacer={() => deshacer(p)}
                    onCorregir={() => corregir(p)}
                  />
                </li>
              ))}
            </ul>
          )}
          {fechaActiva !== "todas" && (
            <p className="text-center text-xs text-navy/50">{formatFechaLarga(fechaActiva)}</p>
          )}
        </>
      )}
      {dialogo}
    </div>
  );
}

function TarjetaActa({
  partido: p,
  base,
  ocupado,
  puedeReabrir,
  onCoincide,
  onNoCoincide,
  onDeshacer,
  onCorregir,
}: {
  partido: Partido;
  base: string;
  ocupado: boolean;
  puedeReabrir: boolean;
  onCoincide: () => void;
  onNoCoincide: () => void;
  onDeshacer: () => void;
  onCorregir: () => void;
}) {
  const estado = estadoDe(p);
  const v = p.verificacion;
  const serie = textoSerie7m(p);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-navy/60">
        <span>
          {formatFechaSinAnio(p.fecha)} · {p.hora} · {p.cancha} · {categoriaLabel(p.categoria)}
          {p.fase && p.fase !== "GRUPOS" ? ` · ${faseLabel(p.fase)}` : ""}
        </span>
        <span className={`rounded-full px-2.5 py-0.5 font-semibold uppercase tracking-wide ${ESTILO[estado]}`}>
          {ETIQUETA[estado]}
        </span>
      </div>

      <p translate="no" className="mt-2 flex items-center justify-center gap-3 text-center font-semibold text-navy">
        <span className="min-w-0 flex-1 text-right">{p.equipo_local?.nombre}</span>
        <span className="heading shrink-0 text-2xl">
          {p.goles_local ?? "–"} : {p.goles_visitante ?? "–"}
        </span>
        <span className="min-w-0 flex-1 text-left">{p.equipo_visitante?.nombre}</span>
      </p>
      {(serie || p.mvp) && (
        <p className="mt-1 text-center text-xs text-navy/60">
          {serie}
          {serie && p.mvp ? " · " : ""}
          {p.mvp && <>MVP: {p.mvp.nombre}</>}
        </p>
      )}

      {estado === "CON_DIFERENCIAS" && v?.nota && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <strong>No coincide:</strong> {v.nota}
          {v.por && <span className="block text-xs text-red-700/70">Anotado por {v.por} a las {hora(v.en)}</span>}
        </p>
      )}
      {estado === "VERIFICADA" && v?.por && (
        <p className="mt-2 text-center text-xs text-emerald-800">
          Verificada por {v.por} a las {hora(v.en)}
        </p>
      )}
      {estado === "EN_CORRECCION" && (
        <p className="mt-2 text-center text-xs text-gold-dark">
          Reabierta para corregir. Cuando termines, finalízala otra vez desde la planilla.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {estado === "EN_CORRECCION" ? (
          <Link
            to={`${base}/planilla?partido=${p.id}`}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-navy px-4 text-sm font-semibold text-cream hover:bg-navy/90"
          >
            Seguir corrigiendo
          </Link>
        ) : (
          <>
            <a
              href={`${base}/partidos/${p.id}/acta`}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-navy/20 px-4 text-sm font-semibold text-navy hover:bg-navy/5"
            >
              Ver acta
            </a>
            {estado !== "VERIFICADA" && (
              <Button size="sm" onClick={onCoincide} loading={ocupado} className="min-h-[44px] flex-1">
                ✓ Coincide
              </Button>
            )}
            {estado === "PENDIENTE" && (
              <Button size="sm" variant="outline" onClick={onNoCoincide} disabled={ocupado} className="min-h-[44px]">
                No coincide
              </Button>
            )}
            {estado === "VERIFICADA" && (
              <Button size="sm" variant="ghost" onClick={onDeshacer} disabled={ocupado} className="min-h-[44px]">
                Deshacer
              </Button>
            )}
            {puedeReabrir && estado !== "VERIFICADA" && (
              <Button size="sm" variant="secondary" onClick={onCorregir} disabled={ocupado} className="min-h-[44px]">
                Reabrir y corregir
              </Button>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
