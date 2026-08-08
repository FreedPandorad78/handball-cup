import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { partidosApi, tiemposMuertosApi } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { eventosApi } from "../../api/eventosApi";
import { arbitrosApi } from "../../api/arbitrosApi";
import { getErrorMessage } from "../../api/client";
import type {
  Evento,
  Jugador,
  Partido,
  TiempoMuerto,
  TipoEvento,
} from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { EventTimeline } from "../../components/handball/EventTimeline";

type Modo = "GOL" | "SANCION";

const TIEMPO_LABEL: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  SEGUNDO_TIEMPO: "2º tiempo",
};

const ETAPA_LABEL: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  DESCANSO: "Descanso",
  SEGUNDO_TIEMPO: "2do tiempo",
  FINALIZADO: "Finalizado",
};

interface EstadoJugador {
  goles: number;
  amonestado: boolean;
  exclusiones: number;
  descalificado: boolean;
}

/* ============ Selección de partido ============ */

export function PlanillaPage() {
  const { data, loading, error, reload } = useAsync(
    () => partidosApi.list({ estado: "EN_CURSO" }),
    [],
  );
  const [seleccionado, setSeleccionado] = useState<Partido | null>(null);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  if (seleccionado) {
    return (
      <PlanillaActiva
        key={seleccionado.id}
        partidoId={seleccionado.id}
        onVolver={() => {
          setSeleccionado(null);
          reload();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <SectionTitle>Planilla en vivo</SectionTitle>
      {!data || data.length === 0 ? (
        <EmptyState
          title="No hay partidos en curso"
          message="Cuando un partido esté EN_CURSO aparecerá aquí para planillar."
        />
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-navy/60">Toca el partido para planillar:</p>
          {data.map((p) => (
            <Card
              key={p.id}
              className="flex cursor-pointer items-center justify-between gap-3 p-4 transition-transform hover:-translate-y-0.5 hover:ring-2 hover:ring-gold"
              onClick={() => setSeleccionado(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSeleccionado(p);
                }
              }}
              aria-label={`Planillar ${p.equipo_local?.nombre ?? "local"} vs ${p.equipo_visitante?.nombre ?? "visitante"}`}
            >
              <span className="min-w-0 truncate font-semibold text-navy">
                {p.equipo_local?.nombre ?? `#${p.equipo_local_id}`} vs{" "}
                {p.equipo_visitante?.nombre ?? `#${p.equipo_visitante_id}`}
              </span>
              <span className="heading shrink-0 text-2xl text-navy">
                {p.goles_local ?? 0}:{p.goles_visitante ?? 0}
              </span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============ Planilla activa ============ */

function PlanillaActiva({
  partidoId,
  onVolver,
}: {
  partidoId: number;
  onVolver: () => void;
}) {
  const inicial = useAsync(async () => {
    const acta = await partidosApi.acta(partidoId);
    const [rosterLocal, rosterVisitante, arbitros] = await Promise.all([
      jugadoresApi.list({ equipo_id: acta.partido.equipo_local_id }),
      jugadoresApi.list({ equipo_id: acta.partido.equipo_visitante_id }),
      arbitrosApi.list(),
    ]);
    return { acta, rosterLocal, rosterVisitante, arbitros };
  }, [partidoId]);

  const [partido, setPartido] = useState<Partido | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [tiemposMuertos, setTiemposMuertos] = useState<TiempoMuerto[]>([]);
  const [modo, setModo] = useState<Modo>("GOL");
  const [minuto, setMinuto] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [planilleroNombre, setPlanilleroNombre] = useState("");
  const [arbitro1, setArbitro1] = useState("");
  const [arbitro2, setArbitro2] = useState("");
  const [toast, setToast] = useState<{ tone: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sancionPara, setSancionPara] = useState<Jugador | null>(null);
  const [cierreAbierto, setCierreAbierto] = useState(false);

  useEffect(() => {
    if (inicial.data) {
      const pt = inicial.data.acta.partido;
      setPartido(pt);
      setEventos(inicial.data.acta.eventos);
      setTiemposMuertos(inicial.data.acta.tiempos_muertos);
      if (pt.arbitros[0]) setArbitro1(String(pt.arbitros[0].id));
      if (pt.arbitros[1]) setArbitro2(String(pt.arbitros[1].id));
    }
  }, [inicial.data]);

  // Estado disciplinario por jugador (derivado de los eventos).
  const estadoPorJugador = useMemo(() => {
    const m = new Map<number, EstadoJugador>();
    for (const e of eventos) {
      if (e.jugador_id == null) continue;
      const s =
        m.get(e.jugador_id) ??
        { goles: 0, amonestado: false, exclusiones: 0, descalificado: false };
      if (e.tipo === "GOL") s.goles += 1;
      else if (e.tipo === "TARJETA_AMARILLA") s.amonestado = true;
      else if (e.tipo === "EXCLUSION_2MIN") s.exclusiones += 1;
      else if (e.tipo === "TARJETA_ROJA") s.descalificado = true;
      m.set(e.jugador_id, s);
    }
    return m;
  }, [eventos]);

  if (inicial.loading || !partido)
    return <LoadingState label="Cargando planilla…" />;
  if (inicial.error)
    return <ErrorState message={inicial.error} onRetry={inicial.reload} />;

  const rosterLocal = inicial.data?.rosterLocal ?? [];
  const rosterVisitante = inicial.data?.rosterVisitante ?? [];
  const arbitros = inicial.data?.arbitros ?? [];
  const todosJugadores = [...rosterLocal, ...rosterVisitante];

  const flash = (tone: "ok" | "err", msg: string) => {
    setToast({ tone, msg });
    window.setTimeout(() => setToast(null), 2200);
  };

  const maxMinuto = partido.duracion_tiempo * 2;

  const minutoValido = () => {
    const n = Number(minuto);
    if (minuto === "" || !Number.isInteger(n) || n < 0) {
      flash("err", "Ingresa un minuto válido");
      return null;
    }
    if (n > maxMinuto) {
      flash("err", `El minuto no puede superar ${maxMinuto}`);
      return null;
    }
    return n;
  };

  const registrar = async (jugador: Jugador, tipo: TipoEvento) => {
    const n = minutoValido();
    if (n === null) return;
    if (busy) return;
    setBusy(true);
    try {
      const res = await eventosApi.create({
        partido_id: partido.id,
        equipo_id: jugador.equipo_id,
        tipo,
        minuto: n,
        jugador_id: jugador.id,
      });
      setPartido(res.partido);
      setEventos((prev) => [...prev, res.evento]);
      const extra = res.descalificado ? " · Descalificado (3ª excl.)" : "";
      flash(
        "ok",
        `${etiqueta(tipo)} · #${jugador.numero_camiseta} · min ${n}${extra}`,
      );
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
      setSancionPara(null);
    }
  };

  const enDescanso = partido.etapa === "DESCANSO";

  const onTapJugador = (jugador: Jugador) => {
    if (enDescanso) {
      flash("err", "En descanso: inicia el 2do tiempo para continuar");
      return;
    }
    const estado = estadoPorJugador.get(jugador.id);
    if (estado?.descalificado) {
      flash("err", `#${jugador.numero_camiseta} está descalificado`);
      return;
    }
    if (modo === "GOL") registrar(jugador, "GOL");
    else setSancionPara(jugador);
  };

  const finalizarPrimerTiempo = async () => {
    if (busy) return;
    if (
      !confirm(
        "¿Finalizar el 1er tiempo? Se congelará el marcador actual del primer tiempo.",
      )
    )
      return;
    setBusy(true);
    try {
      const p = await partidosApi.finPrimerTiempo(partido.id);
      setPartido(p);
      flash(
        "ok",
        `Primer tiempo finalizado: Local ${p.goles_local ?? 0} - ${p.goles_visitante ?? 0} Visitante`,
      );
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const iniciarSegundoTiempo = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const p = await partidosApi.iniciarSegundoTiempo(partido.id);
      setPartido(p);
      flash("ok", "Segundo tiempo iniciado");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const pedirTiempoMuerto = async (equipoId: number) => {
    const n = minutoValido();
    if (n === null || busy) return;
    setBusy(true);
    try {
      const tm = await tiemposMuertosApi.create({
        partido_id: partido.id,
        equipo_id: equipoId,
        minuto: n,
      });
      setTiemposMuertos((prev) => [...prev, tm]);
      flash("ok", `Tiempo muerto #${tm.numero}`);
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const eliminarEvento = async (id: number) => {
    try {
      const res = await eventosApi.remove(id);
      setPartido(res.partido);
      setEventos((prev) => prev.filter((e) => e.id !== id));
      flash("ok", "Evento eliminado");
    } catch (err) {
      flash("err", getErrorMessage(err));
    }
  };

  const deshacer = async () => {
    if (eventos.length === 0 || busy) return;
    setBusy(true);
    try {
      const res = await eventosApi.deshacer(partido.id);
      setPartido(res.partido);
      setEventos((prev) => prev.filter((e) => e.id !== res.deleted));
      flash("ok", "Se deshizo el último evento");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const guardarArbitros = async () => {
    if (!arbitro1 || !arbitro2 || arbitro1 === arbitro2) {
      flash("err", "Selecciona 2 árbitros distintos");
      return;
    }
    setBusy(true);
    try {
      const p = await arbitrosApi.asignar(partido.id, [
        Number(arbitro1),
        Number(arbitro2),
      ]);
      setPartido(p);
      flash("ok", "Árbitros guardados");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const finalizar = async () => {
    if (!planilleroNombre.trim())
      return flash("err", "Escribe el nombre del planillero");
    if (partido.arbitros.length !== 2)
      return flash("err", "Asigna y guarda los 2 árbitros");
    if (!confirm("¿Finalizar el partido? Se publicará el marcador."))
      return;
    setBusy(true);
    try {
      await partidosApi.finalizar(
        partido.id,
        planilleroNombre.trim(),
        observaciones.trim() || undefined,
      );
      onVolver();
    } catch (err) {
      flash("err", getErrorMessage(err));
      setBusy(false);
    }
  };

  const tmUsados = (equipoId: number) =>
    tiemposMuertos.filter((t) => t.equipo_id === equipoId).length;

  return (
    <div className="space-y-4 pb-6">
      <button
        onClick={onVolver}
        className="text-sm font-semibold text-gold-dark hover:underline"
      >
        ← Cambiar de partido
      </button>

      {/* Marcador */}
      {/* Marcador sobre fondo BLANCO con texto oscuro.
          Ojo: Card fija `bg-white` y concatena className sin tailwind-merge, así
          que un `bg-navy` acá NO se aplica (en el CSS `.bg-white` va después y
          gana). Por eso el texto va oscuro: es el fondo real del contenedor. */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col items-center">
          {/* Fila de badges — centrada */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              En vivo
            </span>
            {partido.tiempo_actual && (
              <span className="rounded-full bg-slate-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                {TIEMPO_LABEL[partido.tiempo_actual]}
              </span>
            )}
          </div>

          {/* Fila marcador — columnas laterales iguales (1fr) para que el
              score quede exactamente en el centro sin importar los nombres. */}
          <div className="mt-3 grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <span className="truncate text-right text-sm font-bold leading-tight text-gray-800 sm:text-lg">
              {partido.equipo_local?.nombre ?? "Local"}
            </span>
            <span className="whitespace-nowrap text-center text-5xl font-extrabold leading-none tracking-tight text-gray-900 tabular-nums sm:text-6xl">
              {partido.goles_local ?? 0}
              <span className="mx-1.5 text-gray-500 sm:mx-2">:</span>
              {partido.goles_visitante ?? 0}
            </span>
            <span className="truncate text-left text-sm font-bold leading-tight text-gray-800 sm:text-lg">
              {partido.equipo_visitante?.nombre ?? "Visitante"}
            </span>
          </div>
        </div>
      </Card>

      {/* Etapa del partido: 1er tiempo / Descanso / 2do tiempo */}
      <div className="rounded-xl border border-navy/10 bg-white p-3 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-navy/50">
              Etapa
            </p>
            <p className="heading text-xl text-navy">
              {ETAPA_LABEL[partido.etapa] ?? partido.etapa}
            </p>
          </div>
          {partido.etapa === "PRIMER_TIEMPO" && (
            <Button
              variant="secondary"
              onClick={finalizarPrimerTiempo}
              disabled={busy}
            >
              Finalizar 1er tiempo
            </Button>
          )}
          {partido.etapa === "DESCANSO" && (
            <Button
              variant="success"
              onClick={iniciarSegundoTiempo}
              disabled={busy}
            >
              Iniciar 2do tiempo
            </Button>
          )}
          {partido.etapa === "SEGUNDO_TIEMPO" && (
            <span className="text-xs text-navy/50">
              Finaliza el partido en “Cierre del acta”
            </span>
          )}
        </div>
        {enDescanso && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
            ⏸️ En descanso: el registro está pausado. Inicia el 2do tiempo para
            continuar.
          </p>
        )}
      </div>

      {/* Barra de control: modo + minuto global + deshacer (siempre visible) */}
      <div className="sticky top-16 z-20 space-y-3 rounded-xl bg-cream/95 p-2 shadow-card backdrop-blur">
        <ActionModeToggle modo={modo} onChange={setModo} />
        {/* Centrado real del bloque de minuto: en desktop hay un espaciador
            izquierdo del MISMO ancho que Deshacer, así la columna central
            coincide con el centro del contenedor (con flex-1 el minuto se
            centraba en el espacio sobrante y quedaba corrido a la izquierda).
            En móvil no caben las tres columnas, así que Deshacer baja a una
            segunda fila y el minuto ocupa el ancho completo. */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[6rem_1fr_6rem] sm:items-stretch">
          <div className="hidden sm:block" aria-hidden="true" />
          <MinuteInputCompact value={minuto} onChange={setMinuto} max={maxMinuto} />
          <button
            onClick={deshacer}
            disabled={busy || eventos.length === 0}
            className="flex min-h-[48px] w-full shrink-0 flex-row items-center justify-center gap-2 rounded-xl border-2 border-navy/20 font-semibold text-navy transition-colors hover:bg-navy/5 active:scale-[0.98] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy sm:w-24 sm:flex-col sm:gap-0"
            aria-label="Deshacer último evento"
            title="Elimina el ÚLTIMO evento registrado. Usalo apenas notes el error."
          >
            <span className="text-xl leading-none">↶</span>
            <span className="text-xs">Deshacer</span>
          </button>
        </div>
        <p className="text-center text-xs font-medium text-navy/60">
          {modo === "GOL"
            ? "Toca un jugador para registrar su gol"
            : "Toca un jugador para elegir la sanción"}
          {" · "}
          <span className="text-navy/80">se usará el minuto {minuto || 0}</span>
          {modo === "SANCION" && (
            <>
              {" · "}
              <span
                className="text-navy/50"
                title="A la 3ª exclusión de 2 min el sistema genera la descalificación automáticamente."
              >
                3ª exclusión = roja automática ⓘ
              </span>
            </>
          )}
          {" · "}
          <Link
            to="/staff/guia-planillero"
            className="font-semibold text-gold-dark hover:underline"
          >
            Ver guía
          </Link>
        </p>
      </div>

      {/* Dos columnas de jugadores */}
      <div
        className={`grid grid-cols-2 gap-2 transition-opacity ${
          enDescanso ? "opacity-50" : ""
        }`}
      >
        <TeamPlayerColumn
          titulo={partido.equipo_local?.nombre ?? "Local"}
          jugadores={rosterLocal}
          modo={modo}
          estado={estadoPorJugador}
          onTap={onTapJugador}
          tmUsados={tmUsados(partido.equipo_local_id)}
          onTiempoMuerto={() => pedirTiempoMuerto(partido.equipo_local_id)}
          busy={busy}
        />
        <TeamPlayerColumn
          titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
          jugadores={rosterVisitante}
          modo={modo}
          estado={estadoPorJugador}
          onTap={onTapJugador}
          tmUsados={tmUsados(partido.equipo_visitante_id)}
          onTiempoMuerto={() => pedirTiempoMuerto(partido.equipo_visitante_id)}
          busy={busy}
        />
      </div>

      {/* Timeline */}
      <div>
        <h3 className="heading mb-2 text-lg text-navy">Timeline</h3>
        <EventTimeline
          eventos={eventos}
          jugadores={todosJugadores}
          equipos={[partido.equipo_local, partido.equipo_visitante].filter(
            (e): e is NonNullable<typeof e> => Boolean(e),
          )}
          onDelete={eliminarEvento}
        />
      </div>

      {/* Cierre del acta (árbitros + finalizar), colapsable */}
      <Card className="p-4">
        <button
          onClick={() => setCierreAbierto((v) => !v)}
          className="flex w-full items-center justify-between text-left"
          aria-expanded={cierreAbierto}
        >
          <span className="heading text-lg text-navy">Cierre del acta</span>
          <span className="text-navy/50">{cierreAbierto ? "▲" : "▼"}</span>
        </button>
        {cierreAbierto && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Árbitro 1"
                value={arbitro1}
                onChange={(e) => setArbitro1(e.target.value)}
                placeholder="Selecciona…"
                options={arbitros.map((a) => ({
                  value: String(a.id),
                  label: a.nombre,
                }))}
              />
              <Select
                label="Árbitro 2"
                value={arbitro2}
                onChange={(e) => setArbitro2(e.target.value)}
                placeholder="Selecciona…"
                options={arbitros.map((a) => ({
                  value: String(a.id),
                  label: a.nombre,
                }))}
              />
            </div>
            <Button variant="outline" size="sm" onClick={guardarArbitros} disabled={busy}>
              Guardar árbitros
              {partido.arbitros.length === 2 ? " ✓" : ""}
            </Button>
            <Input
              label="Nombre del planillero *"
              value={planilleroNombre}
              onChange={(e) => setPlanilleroNombre(e.target.value)}
              placeholder="Quién diligencia el acta"
            />
            <Input
              label="Observaciones (opcional)"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
            />
            <Button variant="secondary" fullWidth onClick={finalizar} disabled={busy}>
              Finalizar y publicar marcador
            </Button>
          </div>
        )}
      </Card>

      {/* Menú rápido de sanción */}
      {sancionPara && (
        <QuickSanctionMenu
          jugador={sancionPara}
          minuto={minuto}
          onElegir={(tipo) => registrar(sancionPara, tipo)}
          onCerrar={() => setSancionPara(null)}
          busy={busy}
        />
      )}

      {/* Feedback flotante */}
      {toast && <LiveEventFeedback tone={toast.tone} mensaje={toast.msg} />}
    </div>
  );
}

function etiqueta(tipo: TipoEvento): string {
  return {
    GOL: "Gol",
    TARJETA_AMARILLA: "Amonestación",
    EXCLUSION_2MIN: "Exclusión 2'",
    TARJETA_ROJA: "Descalificación",
  }[tipo];
}

/* ============ Componentes UI ============ */

function ActionModeToggle({
  modo,
  onChange,
}: {
  modo: Modo;
  onChange: (m: Modo) => void;
}) {
  const opciones: [Modo, string][] = [
    ["GOL", "⚽ Gol"],
    ["SANCION", "🟨 Sanción"],
  ];
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-navy/5 p-1" role="tablist">
      {opciones.map(([m, label]) => (
        <button
          key={m}
          role="tab"
          aria-selected={modo === m}
          onClick={() => onChange(m)}
          className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
            modo === m
              ? m === "GOL"
                ? "bg-gold text-navy shadow-sm"
                : "bg-navy text-cream shadow-sm"
              : "text-navy/70 hover:bg-navy/10"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function MinuteInputCompact({
  value,
  onChange,
  max,
}: {
  value: string;
  onChange: (v: string) => void;
  max: number;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(max, n));

  // Ref sincronizado para que el long-press acumule sin closures obsoletos.
  const valueRef = useRef(value);
  valueRef.current = value;
  const timer = useRef<number | null>(null);

  const applyDelta = (delta: number) => {
    const next = String(clamp(Number(valueRef.current || 0) + delta));
    valueRef.current = next;
    onChange(next);
  };
  const stop = () => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  };
  const holdProps = (delta: number) => ({
    onPointerDown: () => {
      applyDelta(delta);
      stop();
      timer.current = window.setInterval(() => applyDelta(delta), 130);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  });

  const btn =
    "flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-navy text-3xl font-bold text-cream select-none active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

  return (
    <div className="w-full rounded-xl border border-navy/10 bg-white p-2 text-center">
      <label
        htmlFor="minuto-registro"
        className="block w-full text-center text-xs font-semibold uppercase tracking-wide text-navy/70"
        title="Ajustá el minuto ANTES de tocar al jugador: es el que se guarda en el evento."
      >
        Minuto de registro
        <span className="ml-1 text-navy/40" aria-hidden="true">
          ⓘ
        </span>
      </label>
      <div className="mt-1 flex w-full items-center justify-center gap-2">
        <button
          type="button"
          {...holdProps(-1)}
          className={btn}
          aria-label="Restar minuto"
        >
          −
        </button>
        <input
          id="minuto-registro"
          type="number"
          min={0}
          max={max}
          value={value}
          onChange={(e) =>
            onChange(
              e.target.value === ""
                ? ""
                : String(clamp(Number(e.target.value))),
            )
          }
          placeholder="0"
          inputMode="numeric"
          className="h-14 w-16 rounded-xl border-2 border-navy/20 text-center text-3xl font-bold text-navy outline-none focus:border-gold focus:ring-2 focus:ring-gold/30"
          aria-label="Minuto de registro"
        />
        <button
          type="button"
          {...holdProps(1)}
          className={btn}
          aria-label="Sumar minuto"
        >
          +
        </button>
      </div>
    </div>
  );
}

function TeamPlayerColumn({
  titulo,
  jugadores,
  modo,
  estado,
  onTap,
  tmUsados,
  onTiempoMuerto,
  busy,
}: {
  titulo: string;
  jugadores: Jugador[];
  modo: Modo;
  estado: Map<number, EstadoJugador>;
  onTap: (j: Jugador) => void;
  tmUsados: number;
  onTiempoMuerto: () => void;
  busy: boolean;
}) {
  return (
    <div className="rounded-xl bg-white p-2 shadow-card">
      <h4 className="mb-2 truncate px-1 text-center text-sm font-bold text-navy">
        {titulo}
      </h4>
      <div className="space-y-1.5">
        {jugadores.length === 0 && (
          <p className="px-1 py-4 text-center text-xs text-navy/40">Sin plantel</p>
        )}
        {jugadores.map((j) => (
          <PlayerActionRow
            key={j.id}
            jugador={j}
            modo={modo}
            estado={estado.get(j.id)}
            onTap={() => onTap(j)}
            busy={busy}
          />
        ))}
      </div>
      <button
        onClick={onTiempoMuerto}
        disabled={busy || tmUsados >= 3}
        className="mt-2 min-h-[40px] w-full rounded-lg border border-navy/15 text-xs font-semibold text-navy/70 transition-colors hover:bg-navy/5 disabled:opacity-40"
      >
        ⏱️ Tiempo muerto ({tmUsados}/3)
      </button>
    </div>
  );
}

function PlayerActionRow({
  jugador,
  modo,
  estado,
  onTap,
  busy,
}: {
  jugador: Jugador;
  modo: Modo;
  estado?: EstadoJugador;
  onTap: () => void;
  busy: boolean;
}) {
  const descalificado = estado?.descalificado;
  return (
    <button
      onClick={onTap}
      disabled={busy || descalificado}
      aria-label={`${jugador.nombre} · ${modo === "GOL" ? "registrar gol" : "sanción"}`}
      className={`flex min-h-[48px] w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
        descalificado
          ? "cursor-not-allowed border-red-200 bg-red-50/60 opacity-70"
          : modo === "GOL"
            ? "border-navy/10 bg-white hover:border-gold hover:bg-gold/10 active:scale-[0.98]"
            : "border-navy/10 bg-white hover:border-navy/40 hover:bg-navy/5 active:scale-[0.98]"
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-display text-sm ${
          descalificado ? "bg-red-500 text-white" : "bg-navy text-cream"
        }`}
      >
        {jugador.numero_camiseta}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-sm font-semibold ${
            descalificado ? "text-navy/50 line-through" : "text-navy"
          }`}
        >
          {jugador.nombre}
        </span>
        <span className="flex items-center gap-1 text-[11px] leading-none">
          {(estado?.goles ?? 0) > 0 && (
            <span className="font-bold text-gold-dark">{estado!.goles}⚽</span>
          )}
          {estado?.amonestado && <span title="Amonestado">🟨</span>}
          {(estado?.exclusiones ?? 0) > 0 && (
            <span className="text-navy/60" title="Exclusiones 2 min">
              2′×{estado!.exclusiones}
            </span>
          )}
          {descalificado && (
            <span className="font-semibold text-red-600">Descalificado</span>
          )}
        </span>
      </span>
    </button>
  );
}

function QuickSanctionMenu({
  jugador,
  minuto,
  onElegir,
  onCerrar,
  busy,
}: {
  jugador: Jugador;
  minuto: string;
  onElegir: (tipo: TipoEvento) => void;
  onCerrar: () => void;
  busy: boolean;
}) {
  const opciones: { tipo: TipoEvento; label: string; clase: string }[] = [
    {
      tipo: "TARJETA_AMARILLA",
      label: "🟨 Amonestación",
      clase: "border-amber-400 text-amber-700 hover:bg-amber-50",
    },
    {
      tipo: "EXCLUSION_2MIN",
      label: "⏱️ Exclusión 2 min",
      clase: "border-navy/30 text-navy hover:bg-navy/5",
    },
    {
      tipo: "TARJETA_ROJA",
      label: "🟥 Descalificación",
      clase: "border-red-400 text-red-700 hover:bg-red-50",
    },
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Sanción para ${jugador.nombre}`}
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-cream p-4 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-navy font-display text-sm text-cream">
              {jugador.numero_camiseta}
            </span>
            <span className="font-semibold text-navy">{jugador.nombre}</span>
          </div>
          <span className="rounded-full bg-navy/10 px-3 py-1 text-sm font-semibold text-navy">
            Minuto {minuto || 0}
          </span>
        </div>
        <div className="grid gap-2">
          {opciones.map((o) => (
            <button
              key={o.tipo}
              onClick={() => onElegir(o.tipo)}
              disabled={busy}
              className={`min-h-[52px] rounded-xl border-2 bg-white text-base font-bold transition-colors active:scale-[0.98] disabled:opacity-50 ${o.clase}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <button
          onClick={onCerrar}
          className="mt-3 min-h-[44px] w-full rounded-xl text-sm font-semibold text-navy/60 hover:bg-navy/5"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function LiveEventFeedback({
  tone,
  mensaje,
}: {
  tone: "ok" | "err";
  mensaje: string;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div
        className={`max-w-sm rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg ${
          tone === "ok" ? "bg-emerald-600" : "bg-red-600"
        }`}
      >
        {mensaje}
      </div>
    </div>
  );
}
