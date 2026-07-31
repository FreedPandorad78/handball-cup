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
          <p className="text-sm text-navy/60">Selecciona el partido en curso:</p>
          {data.map((p) => (
            <Card
              key={p.id}
              className="flex cursor-pointer items-center justify-between p-4 hover:ring-2 hover:ring-gold"
              onClick={() => setSeleccionado(p)}
            >
              <span className="font-semibold text-navy">
                {p.equipo_local?.nombre ?? `#${p.equipo_local_id}`} vs{" "}
                {p.equipo_visitante?.nombre ?? `#${p.equipo_visitante_id}`}
              </span>
              <span className="heading text-2xl text-navy">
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
      setAlert({ tone: "success", message: "Evento registrado." });
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setBusy(false);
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
      <Card className="p-5 text-center">
        <div className="flex items-center justify-center gap-4">
          <span className="flex-1 truncate text-right font-semibold text-navy">
            {partido.equipo_local?.nombre ?? `#${partido.equipo_local_id}`}
          </span>
          <span className="heading text-4xl text-navy">
            {partido.goles_local}
            <span className="mx-2 text-navy/30">:</span>
            {partido.goles_visitante}
          </span>
          <span className="flex-1 truncate text-left font-semibold text-navy">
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
            jugadores={rostersReq.data?.local ?? []}
            jugadorSel={jugadorLocal}
            onSelJugador={setJugadorLocal}
            onRegistrar={(tipo) => registrar("local", tipo)}
            busy={busy}
          />
          <LadoPanel
            titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
            jugadores={rostersReq.data?.visitante ?? []}
            jugadorSel={jugadorVisitante}
            onSelJugador={setJugadorVisitante}
            onRegistrar={(tipo) => registrar("visitante", tipo)}
            busy={busy}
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
  jugadores,
  jugadorSel,
  onSelJugador,
  onRegistrar,
  busy,
}: {
  titulo: string;
  jugadores: Jugador[];
  jugadorSel: string;
  onSelJugador: (v: string) => void;
  onRegistrar: (tipo: TipoEvento) => void;
  busy: boolean;
}) {
  return (
    <Card className="space-y-3 p-4">
      <h4 className="heading text-lg text-navy">{titulo}</h4>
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
      <div className="grid grid-cols-3 gap-2">
        <Button size="sm" onClick={() => onRegistrar("GOL")} disabled={busy}>
          ⚽ Gol
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onRegistrar("TARJETA_AMARILLA")}
          disabled={busy}
        >
          🟨
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onRegistrar("TARJETA_ROJA")}
          disabled={busy}
        >
          🟥
        </Button>
      </div>
    </Card>
  );
}
