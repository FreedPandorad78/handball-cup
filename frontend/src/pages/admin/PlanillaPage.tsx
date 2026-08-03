import { useState } from "react";
import { partidosApi } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { eventosApi } from "../../api/eventosApi";
import { getErrorMessage } from "../../api/client";
import type { Evento, Jugador, Partido, TipoEvento } from "../../api/types";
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
        partidoInicial={seleccionado}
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
                {p.goles_local}:{p.goles_visitante}
              </span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function PlanillaActiva({
  partidoInicial,
  onVolver,
}: {
  partidoInicial: Partido;
  onVolver: () => void;
}) {
  const [partido, setPartido] = useState<Partido>(partidoInicial);
  const [minuto, setMinuto] = useState("");
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  // Identifica el botón exacto que está registrando (ej. "local:GOL") para
  // mostrar el spinner solo en él mientras se deshabilitan todos los demás.
  const [pending, setPending] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [jugadorLocal, setJugadorLocal] = useState("");
  const [jugadorVisitante, setJugadorVisitante] = useState("");

  const rostersReq = useAsync(async () => {
    const [local, visitante] = await Promise.all([
      jugadoresApi.list({ equipo_id: partido.equipo_local_id }),
      jugadoresApi.list({ equipo_id: partido.equipo_visitante_id }),
    ]);
    return { local, visitante };
  }, [partido.equipo_local_id, partido.equipo_visitante_id]);

  const eventosReq = useAsync(
    () => eventosApi.listByPartido(partido.id),
    [partido.id],
  );
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const listaEventos = eventos ?? eventosReq.data ?? [];

  const todosJugadores: Jugador[] = [
    ...(rostersReq.data?.local ?? []),
    ...(rostersReq.data?.visitante ?? []),
  ];

  const registrar = async (
    lado: "local" | "visitante",
    tipo: TipoEvento,
  ) => {
    const minutoNum = Number(minuto);
    if (minuto === "" || !Number.isInteger(minutoNum) || minutoNum < 0) {
      setAlert({ tone: "error", message: "Ingresa un minuto válido (>= 0)." });
      return;
    }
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
      setEventos([...(listaEventos ?? []), res.evento]);
      setAlert({ tone: "success", message: "¡Listo! Evento registrado." });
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
      setEventos(listaEventos.filter((e) => e.id !== id));
      setAlert({ tone: "success", message: "Evento eliminado." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <button
        onClick={onVolver}
        className="text-sm font-semibold text-gold-dark hover:underline"
      >
        ← Cambiar de partido
      </button>

      {/* Marcador */}
      <Card className="bg-navy p-5 text-center text-cream">
        <div className="mb-2 flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-red-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
            En vivo
          </span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <span className="truncate text-right text-sm font-semibold sm:text-base">
            {partido.equipo_local?.nombre ?? `#${partido.equipo_local_id}`}
          </span>
          <span className="heading text-5xl leading-none">
            {partido.goles_local}
            <span className="mx-2 text-cream/40">:</span>
            {partido.goles_visitante}
          </span>
          <span className="truncate text-left text-sm font-semibold sm:text-base">
            {partido.equipo_visitante?.nombre ?? `#${partido.equipo_visitante_id}`}
          </span>
        </div>
      </Card>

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

      {rostersReq.loading ? (
        <LoadingState label="Cargando planteles…" />
      ) : rostersReq.error ? (
        <ErrorState message={rostersReq.error} onRetry={rostersReq.reload} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <LadoPanel
            titulo={partido.equipo_local?.nombre ?? "Local"}
            ladoLabel="Local"
            lado="local"
            jugadores={rostersReq.data?.local ?? []}
            jugadorSel={jugadorLocal}
            onSelJugador={setJugadorLocal}
            onRegistrar={(tipo) => registrar("local", tipo)}
            busy={busy}
            pending={pending}
          />
          <LadoPanel
            titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
            ladoLabel="Visitante"
            lado="visitante"
            jugadores={rostersReq.data?.visitante ?? []}
            jugadorSel={jugadorVisitante}
            onSelJugador={setJugadorVisitante}
            onRegistrar={(tipo) => registrar("visitante", tipo)}
            busy={busy}
            pending={pending}
          />
        </div>
      )}

      <div>
        <h3 className="heading mb-2 text-xl text-navy">Timeline</h3>
        {eventosReq.loading && !eventos ? (
          <LoadingState />
        ) : (
          <EventTimeline
            eventos={listaEventos}
            jugadores={todosJugadores}
            equipos={
              [partido.equipo_local, partido.equipo_visitante].filter(
                (e): e is NonNullable<typeof e> => Boolean(e),
              )
            }
            onDelete={eliminarEvento}
            deletingId={deletingId}
          />
        )}
      </div>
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
  busy: boolean;
  pending: string | null;
}) {
  const isPending = (tipo: TipoEvento) => pending === `${lado}:${tipo}`;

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
          label: `#${j.numero_camiseta} ${j.nombre}`,
        }))}
      />
      {/* Acción principal: gol (mayor peso visual) */}
      <Button
        variant="primary"
        size="lg"
        fullWidth
        onClick={() => onRegistrar("GOL")}
        loading={isPending("GOL")}
        disabled={busy}
        aria-label={`Registrar gol de ${ladoLabel}`}
      >
        ⚽ Gol {ladoLabel}
      </Button>
      {/* Acciones secundarias: tarjetas (menor peso, con color de apoyo) */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="md"
          onClick={() => onRegistrar("TARJETA_AMARILLA")}
          loading={isPending("TARJETA_AMARILLA")}
          disabled={busy}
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
          disabled={busy}
          className="border-red-400 text-red-700 hover:bg-red-50 focus-visible:ring-red-500"
          aria-label={`Registrar tarjeta roja de ${ladoLabel}`}
        >
          🟥 Roja
        </Button>
      </div>
    </Card>
  );
}
