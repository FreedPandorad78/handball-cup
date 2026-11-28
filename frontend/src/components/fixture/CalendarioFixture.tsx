import { faseLabel, GRUPO_FASE_FINAL } from "../../lib/fases";
import { useState } from "react";
import { getErrorMessage } from "../../api/client";
import { fixtureApi } from "../../api/fixtureApi";
import { partidosApi } from "../../api/partidosApi";
import type { Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { CATEGORIAS, categoriaLabel, type Categoria } from "../../lib/categories";
import { formatFechaLarga, hoyLocal } from "../../lib/format";
import { ErrorState } from "../ui/ErrorState";
import { LoadingState } from "../ui/LoadingState";

/**
 * Calendario editable del fixture: cada día como una grilla de canchas × horas
 * con los partidos reales. Toca un partido y luego un hueco libre para
 * moverlo, o toca dos partidos para intercambiarlos (también entre días).
 * Solo se mueven los que no han empezado. Avisa si un equipo queda jugando
 * dos veces el mismo día.
 */

const COLOR: Record<Categoria, string> = {
  CADETE_MASCULINO: "border-l-sky-500",
  CADETE_FEMENINO: "border-l-pink-500",
  INFANTIL_MASCULINO: "border-l-emerald-500",
  INFANTIL_FEMENINO: "border-l-amber-500",
};
const PUNTO: Record<Categoria, string> = {
  CADETE_MASCULINO: "bg-sky-500",
  CADETE_FEMENINO: "bg-pink-500",
  INFANTIL_MASCULINO: "bg-emerald-500",
  INFANTIL_FEMENINO: "bg-amber-500",
};

const norm = (c: string | null) => (c ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const hhmm = (h: string) => h.slice(0, 5);
const vs = (p: Partido) => `${p.equipo_local?.nombre ?? "?"} vs ${p.equipo_visitante?.nombre ?? "?"}`;

type Ultima =
  | { tipo: "intercambio"; a: number; b: number }
  | { tipo: "mover"; id: number; fecha: string; hora: string; cancha: string };

/** Equipos que juegan más de una vez en la lista (un mismo día). */
export function repetidos(partidos: Partido[]): Set<number> {
  const cuenta = new Map<number, number>();
  for (const p of partidos)
    for (const id of [p.equipo_local_id, p.equipo_visitante_id]) cuenta.set(id, (cuenta.get(id) ?? 0) + 1);
  return new Set([...cuenta].filter(([, n]) => n > 1).map(([id]) => id));
}

export function CalendarioFixture({
  canchasConfig = [],
  horasConfig = [],
}: {
  canchasConfig?: string[];
  /** Horarios de los ajustes del fixture: así hay huecos aunque nadie juegue a esa hora. */
  horasConfig?: string[];
}) {
  const { data: partidos, loading, error, reload, refrescar } = useAsync(() => partidosApi.list(), []);
  const [dia, setDia] = useState<string | null>(null);
  const [elegido, setElegido] = useState<Partido | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tono: "ok" | "error"; texto: string } | null>(null);
  const [ultima, setUltima] = useState<Ultima | null>(null);

  if (loading) return <LoadingState label="Cargando el calendario…" />;
  if (error || !partidos) return <ErrorState message={error ?? undefined} onRetry={reload} />;
  if (partidos.length === 0) {
    return <p className="text-sm text-navy/70">Cuando crees el fixture, aquí podrás acomodar cada partido.</p>;
  }

  const dias = [...new Set(partidos.map((p) => p.fecha))].sort();
  const hoy = hoyLocal();
  const actual = dia && dias.includes(dia) ? dia : dias.find((d) => d >= hoy) ?? dias[0];
  // Columnas: las canchas configuradas y las que usen los partidos; filas: todas
  // las horas del torneo, para que la grilla sea la misma todos los días.
  const canchas: string[] = [];
  for (const c of [...canchasConfig, ...partidos.map((p) => p.cancha ?? "")])
    if (c.trim() && !canchas.some((x) => norm(x) === norm(c))) canchas.push(c.trim());
  const horas = [...new Set([...horasConfig, ...partidos.map((p) => hhmm(p.hora))])].sort();
  const delDia = partidos.filter((p) => p.fecha === actual);
  const enCelda = (hora: string, cancha: string) =>
    delDia.find((p) => hhmm(p.hora) === hora && norm(p.cancha) === norm(cancha));
  const dobles = repetidos(delDia);
  const nombresDobles = [
    ...new Set(
      delDia.flatMap((p) => [p.equipo_local, p.equipo_visitante]).filter((e) => e && dobles.has(e.id)).map((e) => e!.nombre),
    ),
  ];
  const categoriasUsadas = CATEGORIAS.filter((c) => partidos.some((p) => p.categoria === c));

  const hacer = async (accion: () => Promise<void>, texto: string, deshacer: Ultima | null) => {
    setOcupado(true);
    setAviso(null);
    try {
      await accion();
      setAviso({ tono: "ok", texto });
      setUltima(deshacer);
    } catch (err) {
      setAviso({ tono: "error", texto: getErrorMessage(err) });
      setUltima(null);
    } finally {
      setElegido(null);
      setOcupado(false);
      await refrescar();
    }
  };

  const tocarPartido = (p: Partido) => {
    if (ocupado) return;
    const movible = p.estado === "PROGRAMADO";
    if (!elegido) {
      if (!movible) setAviso({ tono: "error", texto: "Ese partido ya empezó o terminó: no se mueve." });
      else setElegido(p);
      return;
    }
    if (elegido.id === p.id) return setElegido(null);
    if (!movible) return setAviso({ tono: "error", texto: "Ese partido ya empezó o terminó: no se puede intercambiar." });
    const a = elegido;
    void hacer(
      () => fixtureApi.intercambiar(a.id, p.id),
      `Intercambiados: ${vs(a)} y ${vs(p)}.`,
      { tipo: "intercambio", a: a.id, b: p.id },
    );
  };

  const tocarLibre = (hora: string, cancha: string) => {
    if (!elegido || ocupado) return;
    const a = elegido;
    void hacer(
      async () => {
        await partidosApi.update(a.id, { fecha: actual, hora, cancha });
      },
      `${vs(a)} pasó a ${formatFechaLarga(actual)}, ${hora}, ${cancha}.`,
      { tipo: "mover", id: a.id, fecha: a.fecha, hora: hhmm(a.hora), cancha: a.cancha ?? "" },
    );
  };

  const deshacer = () => {
    if (!ultima) return;
    const u = ultima;
    void hacer(
      u.tipo === "intercambio"
        ? () => fixtureApi.intercambiar(u.a, u.b)
        : async () => {
            await partidosApi.update(u.id, { fecha: u.fecha, hora: u.hora, cancha: u.cancha });
          },
      "Listo, quedó como estaba.",
      null,
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-navy/70" aria-live="polite">
        {elegido ? (
          <>
            Elegiste <strong translate="no">{vs(elegido)}</strong>. Toca un hueco libre para moverlo u otro partido para
            intercambiarlos (puedes cambiar de día).{" "}
            <button type="button" className="font-semibold underline" onClick={() => setElegido(null)}>
              Cancelar
            </button>
          </>
        ) : (
          "Toca un partido y luego un hueco libre para moverlo, o toca dos partidos para intercambiarlos."
        )}
      </p>

      <div className="sin-barra -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Días">
        {dias.map((d) => {
          const n = partidos.filter((p) => p.fecha === d).length;
          const activo = d === actual;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={activo}
              onClick={() => setDia(d)}
              className={`shrink-0 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                activo ? "bg-navy text-cream" : "bg-white text-navy hover:bg-navy/5"
              }`}
            >
              <span className="block font-semibold">{formatFechaLarga(d)}</span>
              <span className={`block text-xs ${activo ? "text-cream/70" : "text-navy/50"}`}>
                {n} {n === 1 ? "partido" : "partidos"}
              </span>
            </button>
          );
        })}
      </div>

      {aviso && (
        <div
          role={aviso.tono === "error" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
            aviso.tono === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"
          }`}
        >
          <span>{aviso.texto}</span>
          {aviso.tono === "ok" && ultima && (
            <button type="button" onClick={deshacer} disabled={ocupado} className="font-semibold underline">
              Deshacer
            </button>
          )}
        </div>
      )}

      {nombresDobles.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
          Ojo: <span translate="no">{nombresDobles.join(", ")}</span>{" "}
          {nombresDobles.length === 1 ? "juega" : "juegan"} dos veces este día.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-navy/10 bg-white">
        <div
          className="grid min-w-full text-sm"
          style={{ gridTemplateColumns: `3.25rem repeat(${canchas.length}, minmax(7.5rem, 1fr))` }}
        >
          <div className="sticky left-0 z-10 border-b border-navy/10 bg-white" />
          {canchas.map((c) => (
            <div key={c} className="border-b border-l border-navy/10 px-2 py-2 text-xs font-semibold text-navy/70">
              {c}
            </div>
          ))}
          {horas.map((h) => (
            <div key={h} className="contents">
              <div className="sticky left-0 z-10 border-b border-navy/5 bg-white px-2 py-2 text-xs font-semibold text-navy">
                {h}
              </div>
              {canchas.map((c) => {
                const p = enCelda(h, c);
                if (!p) {
                  return (
                    <div key={c} className="border-b border-l border-navy/5 p-1.5">
                      <button
                        type="button"
                        aria-label={`Hueco libre: ${h}, ${c}`}
                        disabled={!elegido || ocupado}
                        onClick={() => tocarLibre(h, c)}
                        className={`h-full min-h-[3.25rem] w-full rounded-lg border-2 border-dashed text-xs ${
                          elegido ? "border-gold bg-gold/10 text-navy hover:bg-gold/25" : "border-transparent text-navy/25"
                        }`}
                      >
                        {elegido ? "Mover aquí" : "libre"}
                      </button>
                    </div>
                  );
                }
                const movible = p.estado === "PROGRAMADO";
                const esElegido = elegido?.id === p.id;
                const doble = dobles.has(p.equipo_local_id) || dobles.has(p.equipo_visitante_id);
                return (
                  <div key={c} className="border-b border-l border-navy/5 p-1.5">
                    <button
                      type="button"
                      onClick={() => tocarPartido(p)}
                      aria-pressed={esElegido}
                      aria-label={`${vs(p)}, ${h}, ${c}${movible ? "" : " (ya empezó)"}`}
                      className={`flex h-full min-h-[3.25rem] w-full flex-col justify-center rounded-lg border-l-4 px-2 py-1 text-left transition ${
                        COLOR[p.categoria]
                      } ${
                        esElegido
                          ? "bg-navy text-cream ring-2 ring-gold"
                          : movible
                            ? `bg-cream/70 text-navy hover:bg-cream ${elegido ? "ring-1 ring-gold/60" : ""}`
                            : "bg-navy/5 text-navy/50"
                      } ${doble && !esElegido ? "outline outline-2 outline-amber-400" : ""}`}
                    >
                      <span translate="no" className="break-words text-xs font-semibold leading-tight">
                        {p.equipo_local?.nombre ?? "?"}
                      </span>
                      <span translate="no" className="break-words text-xs font-semibold leading-tight">
                        {p.equipo_visitante?.nombre ?? "?"}
                      </span>
                      <span className={`mt-0.5 text-[10px] ${esElegido ? "text-cream/70" : "text-navy/50"}`}>
                        {categoriaLabel(p.categoria)}
                        {p.grupo ? ` · ${p.grupo === GRUPO_FASE_FINAL ? faseLabel(p.fase) : p.grupo}` : ""}
                        {!movible ? (p.estado === "EN_CURSO" ? " · en juego" : " · terminado") : ""}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {categoriasUsadas.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy/60">
          {categoriasUsadas.map((c) => (
            <li key={c} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-full ${PUNTO[c]}`} />
              {categoriaLabel(c)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
