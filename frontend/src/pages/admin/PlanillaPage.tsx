import { useEffect, useState } from "react";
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
import { Alert, type AlertState } from "../../components/ui/Alert";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { EventTimeline } from "../../components/handball/EventTimeline";

const TIEMPO_LABEL: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  SEGUNDO_TIEMPO: "2º tiempo",
};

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
          message="Inicia un partido desde 'Partidos' para registrar eventos."
        />
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-navy/60">
            Toca el partido en curso para abrir la planilla:
          </p>
          {data.map((p) => (
            <Card
              key={p.id}
              className="flex cursor-pointer items-center justify-between gap-3 p-4 transition-transform hover:-translate-y-0.5 hover:ring-2 hover:ring-gold"
              onClick={() => setSeleccionado(p)}
              role="button"
              tabIndex={0}
              aria-label={`Abrir planilla de ${
                p.equipo_local?.nombre ?? "local"
              } contra ${p.equipo_visitante?.nombre ?? "visitante"}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSeleccionado(p);
                }
              }}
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
  const [minuto, setMinuto] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [planilleroNombre, setPlanilleroNombre] = useState("");
  const [arbitro1, setArbitro1] = useState("");
  const [arbitro2, setArbitro2] = useState("");
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [jugadorLocal, setJugadorLocal] = useState("");
  const [jugadorVisitante, setJugadorVisitante] = useState("");

  useEffect(() => {
    if (inicial.data) {
      const pt = inicial.data.acta.partido;
      setPartido(pt);
      setEventos(inicial.data.acta.eventos);
      setTiemposMuertos(inicial.data.acta.tiempos_muertos);
      // Precarga los árbitros ya asignados (si los hay).
      if (pt.arbitros[0]) setArbitro1(String(pt.arbitros[0].id));
      if (pt.arbitros[1]) setArbitro2(String(pt.arbitros[1].id));
    }
  }, [inicial.data]);

  if (inicial.loading || !partido) return <LoadingState label="Cargando planilla…" />;
  if (inicial.error)
    return <ErrorState message={inicial.error} onRetry={inicial.reload} />;

  const rosterLocal = inicial.data?.rosterLocal ?? [];
  const rosterVisitante = inicial.data?.rosterVisitante ?? [];
  const todosJugadores = [...rosterLocal, ...rosterVisitante];

  // Jugadores descalificados (tarjeta roja) — no pueden registrar más eventos.
  const descalificados = new Set(
    eventos.filter((e) => e.tipo === "TARJETA_ROJA").map((e) => e.jugador_id),
  );

  const arbitros = inicial.data?.arbitros ?? [];

  const validarMinuto = () => {
    const n = Number(minuto);
    if (minuto === "" || !Number.isInteger(n) || n < 0) {
      setAlert({ tone: "error", message: "Ingresa un minuto válido (0 o más)." });
      return null;
    }
    return n;
  };

  const registrar = async (lado: "local" | "visitante", tipo: TipoEvento) => {
    const minutoNum = validarMinuto();
    if (minutoNum === null) return;
    const equipoId =
      lado === "local" ? partido.equipo_local_id : partido.equipo_visitante_id;
    const jugadorSel = lado === "local" ? jugadorLocal : jugadorVisitante;
    if (tipo === "GOL" && !jugadorSel) {
      setAlert({ tone: "error", message: "Selecciona el goleador." });
      return;
    }

    setBusy(true);
    setPending(`${lado}:${tipo}`);
    setAlert(null);
    try {
      const res = await eventosApi.create({
        partido_id: partido.id,
        equipo_id: equipoId,
        tipo,
        minuto: minutoNum,
        jugador_id: jugadorSel ? Number(jugadorSel) : null,
      });
      setPartido(res.partido);
      setEventos((prev) => [...prev, res.evento]);
      setAlert({ tone: "success", message: "¡Listo! Evento registrado." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const pedirTiempoMuerto = async (lado: "local" | "visitante") => {
    const minutoNum = validarMinuto();
    if (minutoNum === null) return;
    const equipoId =
      lado === "local" ? partido.equipo_local_id : partido.equipo_visitante_id;
    setBusy(true);
    setPending(`${lado}:TM`);
    setAlert(null);
    try {
      const tm = await tiemposMuertosApi.create({
        partido_id: partido.id,
        equipo_id: equipoId,
        minuto: minutoNum,
      });
      setTiemposMuertos((prev) => [...prev, tm]);
      setAlert({ tone: "success", message: `Tiempo muerto #${tm.numero} registrado.` });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const eliminarEvento = async (id: number) => {
    setDeletingId(id);
    try {
      const res = await eventosApi.remove(id);
      setPartido(res.partido);
      setEventos((prev) => prev.filter((e) => e.id !== id));
      setAlert({ tone: "success", message: "Evento eliminado." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setDeletingId(null);
    }
  };

  const deshacer = async () => {
    if (eventos.length === 0) return;
    setBusy(true);
    setAlert(null);
    try {
      const res = await eventosApi.deshacer(partido.id);
      setPartido(res.partido);
      setEventos((prev) => prev.filter((e) => e.id !== res.deleted));
      setAlert({ tone: "success", message: "Se deshizo el último evento." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const guardarArbitros = async () => {
    if (!arbitro1 || !arbitro2) {
      setAlert({ tone: "error", message: "Selecciona los 2 árbitros." });
      return;
    }
    if (arbitro1 === arbitro2) {
      setAlert({ tone: "error", message: "Los dos árbitros deben ser distintos." });
      return;
    }
    setBusy(true);
    setAlert(null);
    try {
      const p = await arbitrosApi.asignar(partido.id, [
        Number(arbitro1),
        Number(arbitro2),
      ]);
      setPartido(p);
      setAlert({ tone: "success", message: "Árbitros guardados." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const finalizar = async () => {
    if (!planilleroNombre.trim()) {
      setAlert({ tone: "error", message: "Escribe el nombre del planillero." });
      return;
    }
    if (partido.arbitros.length !== 2) {
      setAlert({
        tone: "error",
        message: "Asigna y guarda los 2 árbitros antes de finalizar.",
      });
      return;
    }
    if (
      !confirm(
        "¿Finalizar el partido? Se publicará el marcador y no podrás registrar más eventos.",
      )
    )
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
      setAlert({ tone: "error", message: getErrorMessage(err) });
      setBusy(false);
    }
  };

  const tmUsados = (equipoId: number) =>
    tiemposMuertos.filter((t) => t.equipo_id === equipoId).length;

  return (
    <div className="space-y-4">
      <button
        onClick={onVolver}
        className="text-sm font-semibold text-gold-dark hover:underline"
      >
        ← Cambiar de partido
      </button>

      {/* Marcador (privado admin: siempre visible) */}
      <Card className="bg-navy p-5 text-center text-cream">
        <div className="mb-2 flex items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-red-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
            En vivo
          </span>
          {partido.tiempo_actual && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-cream/80">
              {TIEMPO_LABEL[partido.tiempo_actual]}
            </span>
          )}
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <span className="truncate text-right text-sm font-semibold sm:text-base">
            {partido.equipo_local?.nombre ?? `#${partido.equipo_local_id}`}
          </span>
          <span className="heading text-5xl leading-none">
            {partido.goles_local ?? 0}
            <span className="mx-2 text-cream/40">:</span>
            {partido.goles_visitante ?? 0}
          </span>
          <span className="truncate text-left text-sm font-semibold sm:text-base">
            {partido.equipo_visitante?.nombre ?? `#${partido.equipo_visitante_id}`}
          </span>
        </div>
      </Card>

      {/* Preparación: árbitros del partido (2 obligatorios antes de finalizar) */}
      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="heading text-xl text-navy">Árbitros</h3>
          {partido.arbitros.length === 2 && (
            <span className="text-xs font-semibold text-emerald-600">
              ✓ Asignados
            </span>
          )}
        </div>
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
        </Button>
      </Card>

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || eventos.length === 0}
          onClick={deshacer}
        >
          ↶ Deshacer último evento
        </Button>
      </div>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      <div className="max-w-[8rem]">
        <Input
          label="Minuto"
          type="number"
          min={0}
          value={minuto}
          onChange={(e) => setMinuto(e.target.value)}
          placeholder="0"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <LadoPanel
          titulo={partido.equipo_local?.nombre ?? "Local"}
          ladoLabel="Local"
          lado="local"
          jugadores={rosterLocal}
          jugadorSel={jugadorLocal}
          onSelJugador={setJugadorLocal}
          onRegistrar={(tipo) => registrar("local", tipo)}
          onTiempoMuerto={() => pedirTiempoMuerto("local")}
          tmUsados={tmUsados(partido.equipo_local_id)}
          descalificados={descalificados}
          busy={busy}
          pending={pending}
        />
        <LadoPanel
          titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
          ladoLabel="Visitante"
          lado="visitante"
          jugadores={rosterVisitante}
          jugadorSel={jugadorVisitante}
          onSelJugador={setJugadorVisitante}
          onRegistrar={(tipo) => registrar("visitante", tipo)}
          onTiempoMuerto={() => pedirTiempoMuerto("visitante")}
          tmUsados={tmUsados(partido.equipo_visitante_id)}
          descalificados={descalificados}
          busy={busy}
          pending={pending}
        />
      </div>

      <div>
        <h3 className="heading mb-2 text-xl text-navy">Timeline</h3>
        <EventTimeline
          eventos={eventos}
          jugadores={todosJugadores}
          equipos={[partido.equipo_local, partido.equipo_visitante].filter(
            (e): e is NonNullable<typeof e> => Boolean(e),
          )}
          onDelete={eliminarEvento}
          deletingId={deletingId}
        />
      </div>

      {/* Finalizar: nombre del planillero (obligatorio) + observaciones */}
      <Card className="space-y-3 p-4">
        <h3 className="heading text-xl text-navy">Finalizar partido</h3>
        <Input
          label="Nombre del planillero *"
          value={planilleroNombre}
          onChange={(e) => setPlanilleroNombre(e.target.value)}
          placeholder="Quién diligencia el acta"
          required
        />
        <Input
          label="Observaciones (opcional)"
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          placeholder="Novedades del partido…"
        />
        <Button variant="secondary" fullWidth onClick={finalizar} disabled={busy}>
          Finalizar y publicar marcador
        </Button>
      </Card>
    </div>
  );
}

function LadoPanel({
  titulo,
  ladoLabel,
  lado,
  jugadores,
  jugadorSel,
  onSelJugador,
  onRegistrar,
  onTiempoMuerto,
  tmUsados,
  descalificados,
  busy,
  pending,
}: {
  titulo: string;
  ladoLabel: string;
  lado: "local" | "visitante";
  jugadores: Jugador[];
  jugadorSel: string;
  onSelJugador: (v: string) => void;
  onRegistrar: (tipo: TipoEvento) => void;
  onTiempoMuerto: () => void;
  tmUsados: number;
  descalificados: Set<number | null>;
  busy: boolean;
  pending: string | null;
}) {
  const isPending = (tipo: string) => pending === `${lado}:${tipo}`;
  const jugadorDescalificado =
    jugadorSel !== "" && descalificados.has(Number(jugadorSel));
  const sinTiemposMuertos = tmUsados >= 3;

  return (
    <Card className="space-y-3 p-4">
      <h4 className="heading text-xl text-navy">{titulo}</h4>
      <Select
        label="Jugador"
        value={jugadorSel}
        onChange={(e) => onSelJugador(e.target.value)}
        placeholder="Selecciona…"
        options={jugadores.map((j) => ({
          value: String(j.id),
          label: `#${j.numero_camiseta} ${j.nombre}${
            descalificados.has(j.id) ? " (descalificado)" : ""
          }`,
        }))}
      />
      {jugadorDescalificado && (
        <p className="rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
          ⛔ Jugador descalificado: no puede registrar más eventos.
        </p>
      )}
      <Button
        variant="primary"
        size="lg"
        fullWidth
        onClick={() => onRegistrar("GOL")}
        loading={isPending("GOL")}
        disabled={busy || jugadorDescalificado}
        aria-label={`Registrar gol de ${ladoLabel}`}
      >
        ⚽ Gol {ladoLabel}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="md"
          onClick={() => onRegistrar("TARJETA_AMARILLA")}
          loading={isPending("TARJETA_AMARILLA")}
          disabled={busy || jugadorDescalificado}
          className="border-amber-400 text-amber-700 hover:bg-amber-50 focus-visible:ring-amber-500"
          aria-label={`Registrar tarjeta amarilla de ${ladoLabel}`}
        >
          🟨 Amarilla
        </Button>
        <Button
          variant="outline"
          size="md"
          onClick={() => onRegistrar("TARJETA_ROJA")}
          loading={isPending("TARJETA_ROJA")}
          disabled={busy || jugadorDescalificado}
          className="border-red-400 text-red-700 hover:bg-red-50 focus-visible:ring-red-500"
          aria-label={`Registrar tarjeta roja de ${ladoLabel}`}
        >
          🟥 Roja
        </Button>
      </div>
      <Button
        variant="ghost"
        size="sm"
        fullWidth
        onClick={onTiempoMuerto}
        loading={isPending("TM")}
        disabled={busy || sinTiemposMuertos}
        aria-label={`Tiempo muerto de ${ladoLabel}`}
      >
        ⏱️ Tiempo muerto ({tmUsados}/3)
      </Button>
    </Card>
  );
}
