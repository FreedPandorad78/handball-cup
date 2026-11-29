import { useEffect, useState } from "react";
import { partidosConPendientes, procesarCola } from "../../lib/colaEnvios";
import { getErrorMessage } from "../../api/client";
import { partidosApi } from "../../api/partidosApi";
import { CATEGORIA_LABEL, type Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../hooks/useAuth";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useDialogo } from "../../components/ui/useDialogo";
import { formatFechaSinAnio, hoyLocal } from "../../lib/format";

/**
 * Inicio del planillero: lo que está jugando su mesa, lo que le toca hoy (con
 * el botón para iniciarlo) y lo que viene. Antes solo listaba los partidos ya
 * en curso: el planillero no tenía cómo iniciar el suyo y dependía de que el
 * organizador lo iniciara desde su panel, aunque la guía y el backend se lo
 * permiten.
 */

const ETAPA: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  DESCANSO: "Descanso",
  SEGUNDO_TIEMPO: "2do tiempo",
};

const porHora = (a: Partido, b: Partido) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora);

function Equipos({ p }: { p: Partido }) {
  return (
    <span translate="no" className="block break-words font-semibold text-navy">
      {p.equipo_local?.nombre ?? "Por definir"} <span className="font-normal text-navy/40">vs</span>{" "}
      {p.equipo_visitante?.nombre ?? "Por definir"}
    </span>
  );
}

/** Categoría, hora y cancha: la guía pide verificar las tres antes de planillar. */
function Datos({ p, conFecha = false }: { p: Partido; conFecha?: boolean }) {
  return (
    <span className="mt-0.5 block text-xs text-navy/60">
      {[conFecha ? formatFechaSinAnio(p.fecha) : "", p.hora.slice(0, 5), CATEGORIA_LABEL[p.categoria], p.cancha]
        .filter(Boolean)
        .join(" · ")}
    </span>
  );
}

function Puesto({ p, usuario }: { p: Partido; usuario: string | null }) {
  const mio = p.planilleros.find((m) => m.username && m.username === usuario);
  if (mio) {
    return (
      <span className="mt-1 inline-block rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-semibold text-gold-dark">
        {mio.rol === "CRONOMETRISTA" ? "Eres el respaldo" : "Planillas tú"}
      </span>
    );
  }
  if (p.planilleros.length === 0) {
    return <span className="mt-1 block text-[11px] text-navy/50">Sin mesa asignada: lo puede llevar cualquier planillero.</span>;
  }
  return null;
}

export function PlanillaInicio({ onAbrir }: { onAbrir: (p: Partido) => void }) {
  const { username, role } = useAuth();
  const esPlanillero = role === "PLANILLERO";
  const { data, loading, error, reload, refrescar } = useAsync(() => partidosApi.list({ mios: true }), []);
  // Si el otro planillero o el organizador inicia el partido, aparece solo.
  useAutoRefresco(refrescar);
  const { confirmar, dialogo } = useDialogo();
  const [iniciando, setIniciando] = useState<number | null>(null);
  // Lo que quedó sin enviar (de cualquier partido) se sigue enviando desde aquí:
  // antes solo salía con la planilla de ese partido abierta.
  const [sinEnviar, setSinEnviar] = useState<Record<number, number>>({});
  useEffect(() => {
    let vivo = true;
    const vaciar = async () => {
      const resto: Record<number, number> = {};
      for (const id of partidosConPendientes()) {
        const cola = await procesarCola(id);
        const n = cola.filter((e) => !e.rechazado).length;
        if (n > 0) resto[id] = n;
      }
      if (vivo) setSinEnviar(resto);
    };
    void vaciar();
    const t = window.setInterval(vaciar, 5000);
    window.addEventListener("online", vaciar);
    return () => {
      vivo = false;
      window.clearInterval(t);
      window.removeEventListener("online", vaciar);
    };
  }, []);
  const [aviso, setAviso] = useState<string | null>(null);

  if (loading) return <LoadingState label="Cargando tus partidos…" />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const hoy = hoyLocal();
  const enJuego = data.filter((p) => p.estado === "EN_CURSO").sort(porHora);
  const deHoy = data.filter((p) => p.estado === "PROGRAMADO" && p.fecha === hoy).sort(porHora);
  // Lo que viene: solo lo asignado a esta persona (los partidos sin mesa son
  // de cualquiera y llenarían la lista de días que no le tocan).
  const proximos = esPlanillero
    ? data
        .filter((p) => p.estado === "PROGRAMADO" && p.fecha > hoy && p.planilleros.some((m) => m.username === username))
        .sort(porHora)
        .slice(0, 3)
    : [];

  const iniciar = async (p: Partido) => {
    const ok = await confirmar({
      titulo: "¿Iniciar este partido?",
      mensaje: (
        <>
          <Equipos p={p} />
          <Datos p={p} />
          <span className="mt-2 block">Verifica que sea el partido que está en tu cancha.</span>
        </>
      ),
      confirmar: "Sí, iniciar",
    });
    if (!ok) return;
    setAviso(null);
    setIniciando(p.id);
    try {
      onAbrir(await partidosApi.iniciar(p.id));
    } catch (err) {
      setAviso(getErrorMessage(err));
      setIniciando(null);
      await refrescar();
    }
  };

  const nada = enJuego.length === 0 && deHoy.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading text-4xl text-navy">Tu mesa</h1>
        <p className="mt-1 text-sm text-navy/70">
          {nada ? "Hoy no tienes partidos." : "Toca un partido para planillarlo."}
        </p>
      </div>

      {aviso && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {aviso}
        </p>
      )}

      {enJuego.length > 0 && (
        <section aria-labelledby="en-juego" className="space-y-2">
          <h2 id="en-juego" className="text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
            Jugando ahora
          </h2>
          {enJuego.map((p) => (
            <Card
              key={p.id}
              className="flex cursor-pointer items-center justify-between gap-3 border-l-4 border-red-500 p-4 transition-transform hover:-translate-y-0.5 hover:ring-2 hover:ring-gold"
              onClick={() => onAbrir(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onAbrir(p);
                }
              }}
              aria-label={`Planillar ${p.equipo_local?.nombre ?? "local"} vs ${p.equipo_visitante?.nombre ?? "visitante"}`}
            >
              <span className="min-w-0">
                <Equipos p={p} />
                <Datos p={p} />
                <Puesto p={p} usuario={username} />
                {sinEnviar[p.id] ? (
                  <span className="mt-1 block text-[11px] font-semibold text-amber-700">
                    {sinEnviar[p.id] === 1 ? "1 evento sin enviar" : `${sinEnviar[p.id]} eventos sin enviar`}: se envían solos
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 text-right">
                <span className="heading block text-3xl text-navy">
                  {p.goles_local ?? 0}:{p.goles_visitante ?? 0}
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-red-600">
                  {ETAPA[p.etapa] ?? "En juego"}
                </span>
              </span>
            </Card>
          ))}
        </section>
      )}

      {deHoy.length > 0 && (
        <section aria-labelledby="hoy" className="space-y-2">
          <h2 id="hoy" className="text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
            Hoy te toca
          </h2>
          {deHoy.map((p) => (
            <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <span className="min-w-0 flex-1">
                <Equipos p={p} />
                <Datos p={p} />
                <Puesto p={p} usuario={username} />
              </span>
              <Button variant="success" loading={iniciando === p.id} disabled={iniciando !== null} onClick={() => iniciar(p)}>
                Iniciar partido
              </Button>
            </Card>
          ))}
        </section>
      )}

      {nada && (
        <Card className="p-5 text-sm text-navy/70">
          Cuando el organizador te asigne un partido para hoy, aparece aquí con el botón para iniciarlo.
        </Card>
      )}

      {proximos.length > 0 && (
        <section aria-labelledby="proximos" className="space-y-2">
          <h2 id="proximos" className="text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
            Tus próximos partidos
          </h2>
          <Card className="p-0">
            <ul className="divide-y divide-navy/5">
              {proximos.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <Equipos p={p} />
                  <Datos p={p} conFecha />
                  <Puesto p={p} usuario={username} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
      {dialogo}
    </div>
  );
}
