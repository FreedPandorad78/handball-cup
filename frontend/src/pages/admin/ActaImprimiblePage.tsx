import { Fragment, useMemo } from "react";
import { textoSerie7m } from "../../lib/serie7m";
import { useNavigate, useParams } from "react-router-dom";
import { partidosApi, type Acta } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import type { Evento, Jugador, Partido, TiempoMuerto } from "../../api/types";
import { CATEGORIA_LABEL, TIPO_EVENTO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { camiseta, compararCamiseta, formatFechaLarga } from "../../lib/format";
import { GRUPO_FASE_FINAL, faseLabel, minutosExclusion } from "../../lib/fases";
import { minutosParaEquipo, rojaConDosMinutos } from "../../lib/sanciones";
import { Button } from "../../components/ui/Button";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";

/**
 * Acta del partido en formato imprimible.
 *
 * Un torneo necesita el registro formal firmable: la plataforma lo tenía todo
 * (marcador, planteles, sanciones, árbitros, mesa, observaciones) pero no había
 * forma de sacarlo de la pantalla.
 *
 * Se resuelve con una vista pensada para imprimir y `window.print()`, en vez de
 * generar el PDF en el servidor. El navegador ya sabe paginar y todos ofrecen
 * "Guardar como PDF" —también en celular—, así que esto no agrega ninguna
 * dependencia ni trabajo al backend, que en el plan gratuito de Render es el
 * recurso escaso. Si algún día hace falta exportar TODAS las actas de una
 * jornada sin abrir el navegador, ahí sí conviene generarlo en el backend.
 *
 * Vive fuera de AdminLayout a propósito: así la cabecera y la navegación del
 * panel no aparecen en el papel.
 */
export interface DatosActa {
  acta: Acta;
  plantelLocal: Jugador[];
  plantelVisitante: Jugador[];
}

/** El acta de un partido con los planteles de los dos equipos. */
export async function cargarActa(partidoId: number): Promise<DatosActa> {
  const acta = await partidosApi.acta(partidoId);
  const [local, visitante] = await Promise.all([
    jugadoresApi.list({ equipo_id: acta.partido.equipo_local_id }),
    jugadoresApi.list({ equipo_id: acta.partido.equipo_visitante_id }),
  ]);
  return { acta, plantelLocal: local, plantelVisitante: visitante };
}

/**
 * `volverA` es adónde lleva «Volver» si se abrió el acta directamente; si se
 * llegó desde otra pantalla del panel, vuelve a esa (Partidos o Reportes).
 */
export function ActaImprimiblePage({
  volverA = "/admin/partidos",
}: {
  volverA?: string;
} = {}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const partidoId = Number(id);

  const datosReq = useAsync(() => cargarActa(partidoId), [partidoId]);

  const volver = () => {
    // `idx` lo pone react-router: > 0 significa que hay una pantalla propia atrás.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(volverA);
  };

  if (Number.isNaN(partidoId)) {
    return <ErrorState message="Partido inválido." volverA={volverA} />;
  }
  if (datosReq.loading) return <LoadingState label="Cargando el acta…" />;
  if (datosReq.error || !datosReq.data) {
    return (
      <ErrorState
        message={datosReq.error ?? "No se pudo cargar el acta."}
        onRetry={datosReq.reload}
        volverA={volverA}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl bg-white px-6 py-8 text-navy print:px-0 print:py-0">
      {/* Barra de acciones: no va al papel. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" onClick={volver}>
          ← Volver
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          Imprimir / Guardar PDF
        </Button>
      </div>
      <ActaDocumento datos={datosReq.data} />
    </div>
  );
}

/** El acta en sí (lo que va al papel). */
export function ActaDocumento({ datos }: { datos: DatosActa }) {
  const { acta, plantelLocal, plantelVisitante } = datos;
  const { partido, eventos, tiempos_muertos } = acta;

  return (
    <>
      <Encabezado partido={partido} />
      <Marcador partido={partido} />

      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Plantel
          titulo={partido.equipo_local?.nombre ?? "Local"}
          jugadores={plantelLocal}
          eventos={eventos}
          minutosExcl={minutosExclusion(partido.fase)}
        />
        <Plantel
          titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
          jugadores={plantelVisitante}
          eventos={eventos}
          minutosExcl={minutosExclusion(partido.fase)}
        />
      </div>

      <Cronologia
        eventos={eventos}
        jugadores={[...plantelLocal, ...plantelVisitante]}
        partido={partido}
      />
      <TiemposMuertos tiempos={tiempos_muertos} partido={partido} />
      <Cierre partido={partido} />
    </>
  );
}

/* ============ Secciones ============ */

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="evitar-corte mt-6">
      <h2 className="mb-2 border-b border-navy/30 pb-1 font-display text-base tracking-wide">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-navy/50">
        {etiqueta}
      </dt>
      <dd className="text-sm font-semibold">{valor}</dd>
    </div>
  );
}

function Encabezado({ partido }: { partido: Partido }) {
  return (
    <header className="evitar-corte border-b-2 border-navy pb-3">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-display text-2xl tracking-wide">
          Acta de partido
        </h1>
        <span className="text-xs text-navy/60">
          Medellín Handball Cup · N.º {partido.id}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Dato
          etiqueta="Categoría"
          valor={CATEGORIA_LABEL[partido.categoria] ?? partido.categoria}
        />
        <Dato
          etiqueta="Grupo / Fase"
          valor={[partido.grupo === GRUPO_FASE_FINAL ? "" : `Grupo ${partido.grupo}`, faseLabel(partido.fase)].filter(Boolean).join(" · ") || "—"}
        />
        <Dato etiqueta="Fecha" valor={formatFechaLarga(partido.fecha)} />
        <Dato
          etiqueta="Hora / Cancha"
          valor={`${partido.hora}${partido.cancha ? ` · ${partido.cancha}` : ""}`}
        />
      </dl>
    </header>
  );
}

function Marcador({ partido }: { partido: Partido }) {
  const hayDescanso =
    partido.goles_local_t1 !== null && partido.goles_visitante_t1 !== null;
  return (
    <div className="evitar-corte mt-5 flex items-center justify-center gap-6 rounded-lg border border-navy/25 px-4 py-4">
      <span className="flex-1 text-right font-display text-lg leading-tight">
        {partido.equipo_local?.nombre ?? "—"}
      </span>
      <div className="text-center">
        <div className="font-display text-4xl leading-none">
          {partido.goles_local ?? "—"} : {partido.goles_visitante ?? "—"}
        </div>
        {textoSerie7m(partido) && (
          <div className="mt-1 text-xs font-semibold">{textoSerie7m(partido)}</div>
        )}
        {hayDescanso && (
          <div className="mt-1 text-[10px] uppercase tracking-wide text-navy/50">
            Descanso {partido.goles_local_t1} : {partido.goles_visitante_t1}
          </div>
        )}
      </div>
      <span className="flex-1 font-display text-lg leading-tight">
        {partido.equipo_visitante?.nombre ?? "—"}
      </span>
    </div>
  );
}

/** Goles y sanciones de un jugador, contados sobre el acta. */
function resumenDe(eventos: Evento[], jugadorId: number) {
  const suyos = eventos.filter((e) => e.jugador_id === jugadorId);
  return {
    goles: suyos.filter((e) => e.tipo === "GOL").length,
    amarillas: suyos.filter((e) => e.tipo === "TARJETA_AMARILLA").length,
    exclusiones: suyos.filter((e) => e.tipo === "EXCLUSION_2MIN").length,
    rojas: suyos.filter((e) => e.tipo === "TARJETA_ROJA").length,
  };
}

function Plantel({
  titulo,
  jugadores,
  eventos,
  minutosExcl,
}: {
  titulo: string;
  jugadores: Jugador[];
  eventos: Evento[];
  /** 1 en grupos, 2 en la fase final. */
  minutosExcl: number;
}) {
  const ordenados = [...jugadores].sort(
    (a, b) => compararCamiseta(a.numero_camiseta, b.numero_camiseta),
  );
  return (
    <section className="evitar-corte">
      <h2 className="mb-2 border-b border-navy/30 pb-1 font-display text-base tracking-wide">
        {titulo}
      </h2>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-wide text-navy/50">
            <th className="w-8 pb-1">#</th>
            <th className="pb-1">Jugador</th>
            <th className="w-8 pb-1 text-center" title="Goles">
              G
            </th>
            <th className="w-16 pb-1 text-center">Sanc.</th>
          </tr>
        </thead>
        <tbody>
          {ordenados.map((j) => {
            const r = resumenDe(eventos, j.id);
            const sanciones = [
              r.amarillas ? `${r.amarillas}A` : "",
              r.exclusiones ? `${r.exclusiones}×${minutosExcl}'` : "",
              r.rojas ? "R" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <tr key={j.id} className="border-t border-navy/10">
                <td className="py-1 font-semibold">{camiseta(j.numero_camiseta)}</td>
                <td className="py-1">{j.nombre}</td>
                <td className="py-1 text-center font-semibold">
                  {r.goles || ""}
                </td>
                <td className="py-1 text-center">{sanciones}</td>
              </tr>
            );
          })}
          {ordenados.length === 0 && (
            <tr>
              <td colSpan={4} className="py-2 text-navy/50">
                Sin plantel registrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

function Cronologia({
  eventos,
  jugadores,
  partido,
}: {
  eventos: Evento[];
  jugadores: Jugador[];
  partido: Partido;
}) {
  const nombre = useMemo(
    () => new Map(jugadores.map((j) => [j.id, j])),
    [jugadores],
  );
  const ordenados = [...eventos].sort(
    (a, b) => a.minuto - b.minuto || a.id - b.id,
  );

  return (
    <Seccion titulo="Cronología">
      {ordenados.length === 0 ? (
        <p className="text-xs text-navy/50">Sin jugadas registradas.</p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-navy/50">
              <th className="w-10 pb-1">Min</th>
              <th className="w-16 pb-1">Tiempo</th>
              <th className="pb-1">Equipo</th>
              <th className="pb-1">Jugador</th>
              <th className="pb-1">Incidencia</th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map((e) => {
              const j = e.jugador_id ? nombre.get(e.jugador_id) : null;
              const esLocal = e.equipo_id === partido.equipo_local_id;
              const fila = (
                <tr key={e.id} className="border-t border-navy/10">
                  <td className="py-1 font-semibold">{e.minuto}'</td>
                  <td className="py-1 text-navy/60">
                    {/* Misma regla que el marcador por tiempos del backend:
                        sin tiempo registrado (actas viejas) cuenta como 1.º. */}
                    {e.tiempo === "SEGUNDO_TIEMPO" ? "2.º" : "1.º"}
                  </td>
                  <td className="py-1">
                    {esLocal
                      ? partido.equipo_local?.nombre
                      : partido.equipo_visitante?.nombre}
                  </td>
                  <td className="py-1">
                    {j ? `${camiseta(j.numero_camiseta)} · ${j.nombre}` : "—"}
                  </td>
                  <td className="py-1">{TIPO_EVENTO_LABEL[e.tipo]}</td>
                </tr>
              );
              if (!rojaConDosMinutos(e, ordenados)) return fila;
              // La roja deja al equipo con uno menos lo que dura una exclusión
              // en esta fase: 1 minuto en grupos, 2 en la fase final.
              return (
                <Fragment key={e.id}>
                  {fila}
                  <tr className="text-navy/70">
                    <td className="py-1">{e.minuto}'</td>
                    <td className="py-1">{e.tiempo === "SEGUNDO_TIEMPO" ? "2.º" : "1.º"}</td>
                    <td className="py-1">
                      {esLocal ? partido.equipo_local?.nombre : partido.equipo_visitante?.nombre}
                    </td>
                    <td className="py-1">—</td>
                    <td className="py-1">{minutosParaEquipo(minutosExclusion(partido.fase))} (por la descalificación)</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </Seccion>
  );
}

function TiemposMuertos({
  tiempos,
  partido,
}: {
  tiempos: TiempoMuerto[];
  partido: Partido;
}) {
  const de = (equipoId: number) =>
    tiempos
      .filter((t) => t.equipo_id === equipoId)
      .sort((a, b) => a.minuto - b.minuto)
      .map((t) => `${t.minuto}'`)
      .join(", ") || "—";

  return (
    <Seccion titulo="Tiempos muertos">
      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div className="flex gap-2">
          <dt className="text-navy/50">{partido.equipo_local?.nombre}:</dt>
          <dd className="font-semibold">{de(partido.equipo_local_id)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-navy/50">{partido.equipo_visitante?.nombre}:</dt>
          <dd className="font-semibold">{de(partido.equipo_visitante_id)}</dd>
        </div>
      </dl>
    </Seccion>
  );
}

function LineaFirma({ rol, nombre }: { rol: string; nombre?: string | null }) {
  return (
    <div className="evitar-corte">
      <div className="h-10 border-b border-navy/50" />
      <p className="mt-1 text-[10px] uppercase tracking-wide text-navy/50">
        {rol}
      </p>
      {nombre && <p className="text-xs font-semibold">{nombre}</p>}
    </div>
  );
}

function Cierre({ partido }: { partido: Partido }) {
  const anotador = partido.planilleros.find((p) => p.rol === "ANOTADOR");
  const cronometrista = partido.planilleros.find(
    (p) => p.rol === "CRONOMETRISTA",
  );

  return (
    <>
      {partido.mvp && (
        <Seccion titulo="MVP del partido">
          <p className="text-xs">
            <span className="font-semibold">
              {partido.mvp.numero_camiseta != null ? `#${partido.mvp.numero_camiseta} ` : ""}
              {partido.mvp.nombre}
            </span>
            {" · "}
            {partido.mvp.equipo_id === partido.equipo_local_id
              ? partido.equipo_local?.nombre
              : partido.equipo_visitante?.nombre}
          </p>
        </Seccion>
      )}
      <Seccion titulo="Observaciones">
        {partido.observaciones ? (
          <p className="whitespace-pre-wrap text-xs">{partido.observaciones}</p>
        ) : (
          /* Renglones en blanco: el acta se completa a mano si hace falta. */
          <div className="space-y-4 pt-2">
            <div className="border-b border-navy/20" />
            <div className="border-b border-navy/20" />
          </div>
        )}
      </Seccion>

      <Seccion titulo="Firmas">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 pt-2 sm:grid-cols-2">
          {partido.arbitros.map((a, i) => (
            <LineaFirma key={a.id} rol={`Árbitro ${i + 1}`} nombre={a.nombre} />
          ))}
          {partido.arbitros.length === 0 && (
            <>
              <LineaFirma rol="Árbitro 1" />
              <LineaFirma rol="Árbitro 2" />
            </>
          )}
          <LineaFirma
            rol="Planillero"
            nombre={anotador?.nombre ?? partido.planillero_nombre}
          />
          {cronometrista && <LineaFirma rol="Planillero" nombre={cronometrista.nombre} />}
        </div>
      </Seccion>
    </>
  );
}
