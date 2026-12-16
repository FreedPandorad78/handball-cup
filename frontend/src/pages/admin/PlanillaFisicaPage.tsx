import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { partidosApi } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { inscripcionesApi } from "../../api/inscripcionesApi";
import type { Jugador, Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { CATEGORIAS, categoriaLabel, type Categoria } from "../../lib/categories";
import { compararCamiseta, formatFechaLarga } from "../../lib/format";
import { GRUPO_FASE_FINAL, esFaseDeGrupos, faseLabel, minutosExclusion } from "../../lib/fases";
import { LOGO_MHC } from "../../lib/marca";
import { Button } from "../../components/ui/Button";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";

/**
 * Planilla de juego física, en blanco, para llenar a mano en la mesa.
 *
 * Copia el formato de la planilla en Excel que usaba la organización
 * («Planilla de Juego»): equipos A y B, marcador por tiempos, tiempos muertos,
 * conteo de goles 1–50, jugadores con faltas y goles, oficiales, firmas,
 * observaciones de los árbitros y mesa. La diferencia es que sale ya llena con
 * lo que el sistema sabe antes del partido (equipos, planteles sin el número,
 * cuerpo técnico, fecha, hora, cancha, árbitros y mesa) y se imprime en
 * horizontal, una hoja por partido.
 */

const FILAS_JUGADORES = 16;
const FILAS_OFICIALES = ["Of. A", "Of. B", "Of. C", "Of. D"];

export interface DatosPlanillaFisica {
  partido: Partido;
  local: Jugador[];
  visitante: Jugador[];
  /** Cuerpo técnico por equipo (entrenador y asistentes), si se pudo leer. */
  oficiales: Map<number, string[]>;
}

/**
 * Entrenador y asistentes de cada equipo, sacados de su inscripción. Solo la
 * gestión puede leer las inscripciones: si no se puede, los renglones de los
 * oficiales quedan en blanco para llenarlos a mano.
 */
async function cargarOficiales(equipoIds: number[]): Promise<Map<number, string[]>> {
  const mapa = new Map<number, string[]>();
  try {
    const todas = await inscripcionesApi.list();
    const ids = new Set(equipoIds);
    const suyas = todas.filter((i) => i.equipo_id != null && ids.has(i.equipo_id));
    const detalles = await Promise.all(suyas.map((i) => inscripcionesApi.get(i.id)));
    for (const ins of detalles) {
      if (ins.equipo_id == null) continue;
      const personas = ins.personas ?? [];
      const nombres = [
        ...personas.filter((p) => p.tipo === "ENTRENADOR"),
        ...personas.filter((p) => p.tipo === "ASISTENTE"),
      ].map((p) => p.nombre);
      mapa.set(ins.equipo_id, nombres);
    }
  } catch {
    // Sin permiso o sin red: se llenan a mano.
  }
  return mapa;
}

export async function cargarPlanillasFisicas(
  partidos: Partido[],
): Promise<DatosPlanillaFisica[]> {
  const equipoIds = [
    ...new Set(partidos.flatMap((p) => [p.equipo_local_id, p.equipo_visitante_id])),
  ];
  const [planteles, oficiales] = await Promise.all([
    Promise.all(equipoIds.map((id) => jugadoresApi.list({ equipo_id: id }))),
    cargarOficiales(equipoIds),
  ]);
  const plantelDe = new Map(equipoIds.map((id, i) => [id, planteles[i]]));
  return partidos.map((partido) => ({
    partido,
    local: plantelDe.get(partido.equipo_local_id) ?? [],
    visitante: plantelDe.get(partido.equipo_visitante_id) ?? [],
    oficiales,
  }));
}

/* ============ Páginas ============ */

function Hoja({
  children,
  volver,
  textoVolver,
  imprimir,
}: {
  children: React.ReactNode;
  volver: () => void;
  textoVolver: string;
  imprimir?: string;
}) {
  return (
    <div className="planilla-fisica mx-auto max-w-[1100px] bg-white px-4 py-6 text-black print:max-w-none print:p-0">
      {/* Esta hoja va en horizontal; el resto de impresiones siguen en vertical. */}
      <style>{`@page { size: letter landscape; margin: 7mm; }`}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" onClick={volver}>
          {textoVolver}
        </Button>
        {imprimir && (
          <Button variant="primary" onClick={() => window.print()}>
            {imprimir}
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

/** Planilla de un partido: `partidos/:id/planilla-fisica`. */
export function PlanillaFisicaPage({ volverA = "/admin/partidos" }: { volverA?: string } = {}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const partidoId = Number(id);

  const req = useAsync(async () => {
    const partido = await partidosApi.get(partidoId);
    const [datos] = await cargarPlanillasFisicas([partido]);
    return datos;
  }, [partidoId]);

  const volver = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(volverA);
  };

  if (Number.isNaN(partidoId)) return <ErrorState message="Partido inválido." volverA={volverA} />;
  if (req.loading) return <LoadingState label="Preparando la planilla…" />;
  if (req.error || !req.data) {
    return <ErrorState message={req.error ?? undefined} onRetry={req.reload} volverA={volverA} />;
  }

  return (
    <Hoja volver={volver} textoVolver="← Volver" imprimir="Imprimir / Guardar PDF">
      <AvisoHorizontal />
      <PlanillaFisicaDocumento datos={req.data} />
    </Hoja>
  );
}

/** Todas las planillas de un día: `planillas-fisicas?fecha=AAAA-MM-DD[&categoria=]`. */
export function PlanillasFisicasDelDiaPage({ volverA = "/admin/partidos" }: { volverA?: string }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fecha = params.get("fecha") ?? "";
  const pedida = params.get("categoria");
  const categoria = CATEGORIAS.includes(pedida as Categoria) ? (pedida as Categoria) : undefined;

  const req = useAsync(async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return [];
    const partidos = await partidosApi.list({ fecha, categoria });
    partidos.sort((a, b) => a.hora.localeCompare(b.hora) || a.id - b.id);
    return cargarPlanillasFisicas(partidos);
  }, [fecha, categoria]);

  if (req.loading) return <LoadingState label="Preparando las planillas…" />;
  if (req.error || !req.data) {
    return <ErrorState message={req.error ?? undefined} onRetry={req.reload} volverA={volverA} />;
  }
  const datos = req.data;
  const titulo = `Planillas del ${fecha ? formatFechaLarga(fecha) : "día"}${
    categoria ? ` · ${categoriaLabel(categoria)}` : ""
  }`;

  return (
    <Hoja
      volver={() => navigate(volverA)}
      textoVolver="← Volver"
      imprimir={datos.length > 0 ? `Imprimir / Guardar PDF (${datos.length})` : undefined}
    >
      <div className="mb-4 space-y-2 print:hidden">
        <h1 className="heading text-2xl text-navy">{titulo}</h1>
        {datos.length > 0 ? (
          <AvisoHorizontal />
        ) : (
          <p className="rounded-xl bg-navy/5 p-4 text-sm text-navy/70">Ese día no hay partidos.</p>
        )}
      </div>
      {datos.map((d, i) => (
        <div
          key={d.partido.id}
          className={
            i > 0
              ? "acta-siguiente mt-10 border-t-4 border-dashed border-navy/20 pt-6 print:mt-0 print:border-0 print:pt-0"
              : ""
          }
        >
          <PlanillaFisicaDocumento datos={d} />
        </div>
      ))}
    </Hoja>
  );
}

function AvisoHorizontal() {
  return (
    <p className="mb-4 text-sm text-navy/70 print:hidden">
      Cada partido sale en una hoja <strong>horizontal</strong>. Si la impresora no la gira sola,
      elige «Horizontal» en la ventana de imprimir.
    </p>
  );
}

/* ============ La planilla ============ */

/** «CADETES» / «FEMENINA» como en la planilla de Excel. */
function categoriaYRama(categoria: string): [string, string] {
  const [cat, rama] = categoria.split("_");
  return [
    cat === "CADETE" ? "CADETES" : cat === "INFANTIL" ? "INFANTIL" : cat,
    rama === "FEMENINO" ? "FEMENINA" : rama === "MASCULINO" ? "MASCULINA" : rama ?? "",
  ];
}

const B = "border border-black";
const G = "border-2 border-black"; // bordes gruesos como en el Excel

export function PlanillaFisicaDocumento({ datos }: { datos: DatosPlanillaFisica }) {
  const { partido, local, visitante, oficiales } = datos;
  const [cat, rama] = categoriaYRama(partido.categoria);
  const grupos = esFaseDeGrupos(partido.fase);
  const excl = `${minutosExclusion(partido.fase)}'`;
  const grupoFase =
    partido.grupo && partido.grupo !== GRUPO_FASE_FINAL
      ? `${partido.grupo}${partido.fase && !grupos ? ` · ${faseLabel(partido.fase)}` : ""}`
      : faseLabel(partido.fase) || "—";
  const anotador = partido.planilleros.find((p) => p.rol === "ANOTADOR");
  const respaldo = partido.planilleros.find((p) => p.rol === "CRONOMETRISTA");

  return (
    <article className="pf text-[10px] leading-tight text-black">
      {/* Encabezado */}
      <header className="flex items-center gap-4 pb-1">
        <img src={LOGO_MHC} alt="Medellín Handball Cup" className="h-10 w-auto" />
        <h1 className="flex-1 text-center text-2xl font-bold tracking-wide">Planilla de Juego</h1>
        <span className="w-28 text-right text-[9px]">Partido N.º {partido.id}</span>
      </header>

      {/* Equipos y marcador */}
      <div className="flex gap-3">
        <table className={`border-collapse ${G} flex-[3]`}>
          <thead>
            <tr>
              <th colSpan={2} className={B}>Equipo Local</th>
              <th colSpan={2} className={B}>Equipo Visitante</th>
            </tr>
          </thead>
          <tbody>
            <tr className="h-7">
              <td className={`${B} w-6 text-left text-sm font-bold`}>A</td>
              <td className={`${B} text-center text-sm font-bold uppercase`}>
                {partido.equipo_local?.nombre ?? ""}
              </td>
              <td className={`${B} w-6 text-left text-sm font-bold`}>B</td>
              <td className={`${B} text-center text-sm font-bold uppercase`}>
                {partido.equipo_visitante?.nombre ?? ""}
              </td>
            </tr>
          </tbody>
        </table>
        <Resultado titulo="1º Tiempo" />
        <Resultado titulo="Final" />
      </div>

      {/* Datos del partido y tiempos muertos */}
      <div className="mt-1.5 flex gap-3">
        <table className={`border-collapse ${G} flex-[3]`}>
          <thead>
            <tr>
              <th className={B}>Cancha</th>
              <th className={B}>Categoría</th>
              <th className={B}>Rama</th>
              <th className={B}>{grupos ? "Grupo" : "Fase"}</th>
              <th className={B}>Fecha</th>
              <th className={B}>Hora</th>
            </tr>
          </thead>
          <tbody>
            <tr className="h-6 text-center text-[11px]">
              <td className={B}>{partido.cancha ?? ""}</td>
              <td className={B}>{cat}</td>
              <td className={B}>{rama}</td>
              <td className={B}>{grupoFase}</td>
              <td className={B}>{formatoFecha(partido.fecha)}</td>
              <td className={B}>{partido.hora}</td>
            </tr>
          </tbody>
        </table>
        {/* En grupos hay 1 tiempo muerto por tiempo; en la fase final, 3 por partido. */}
        <TimeOut lado="A" casillas={grupos ? ["1º t", "2º t"] : ["1", "2", "3"]} />
        <TimeOut lado="B" casillas={grupos ? ["1º t", "2º t"] : ["1", "2", "3"]} />
      </div>

      {/* Conteo de goles 1–50 */}
      <div className="mt-1.5 grid grid-cols-2 gap-3">
        <ConteoGoles />
        <ConteoGoles />
      </div>

      {/* Jugadores y oficiales */}
      <div className="mt-1.5 grid grid-cols-2 gap-3">
        <TablaEquipo
          letra="A"
          jugadores={local}
          oficiales={oficiales.get(partido.equipo_local_id) ?? []}
          excl={excl}
        />
        <TablaEquipo
          letra="B"
          jugadores={visitante}
          oficiales={oficiales.get(partido.equipo_visitante_id) ?? []}
          excl={excl}
        />
      </div>

      {/* Firmas de los oficiales responsables */}
      <div className="mt-1.5 flex items-stretch gap-0">
        <div className={`${G} flex flex-1`}>
          <span className="flex w-8 items-center justify-center border-r border-black text-sm font-bold">A</span>
          <span className="h-8 flex-1" />
        </div>
        <div className="flex w-56 items-center justify-center px-2 text-center font-bold">
          Firmas de los Oficiales Responsables de Equipo
        </div>
        <div className={`${G} flex flex-1`}>
          <span className="h-8 flex-1" />
          <span className="flex w-8 items-center justify-center border-l border-black text-sm font-bold">B</span>
        </div>
      </div>

      {/* Observaciones */}
      <div className={`${G} mt-1.5`}>
        <div className="border-b border-black px-1 font-bold">Observaciones de los árbitros</div>
        <div className="h-10" />
      </div>

      {/* Árbitros y mesa */}
      <div className="mt-1.5 grid grid-cols-2 gap-3">
        <Personal
          titulo="Árbitros"
          nombres={[partido.arbitros[0]?.nombre, partido.arbitros[1]?.nombre]}
        />
        <Personal
          titulo="Oficiales de mesa"
          nombres={[anotador?.nombre ?? partido.planillero_nombre ?? undefined, respaldo?.nombre ?? undefined]}
        />
      </div>
    </article>
  );
}

/** AAAA-MM-DD → DD-MM-AAAA, como en la planilla. */
function formatoFecha(iso: string): string {
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}-${m}-${a}` : iso;
}

function Resultado({ titulo }: { titulo: string }) {
  return (
    <table className={`border-collapse ${G} flex-1`}>
      <thead>
        <tr>
          <th colSpan={4} className={B}>{titulo}</th>
        </tr>
      </thead>
      <tbody>
        <tr className="h-7">
          <td className={`${B} w-6 text-sm font-bold`}>A:</td>
          <td className={B} />
          <td className={`${B} w-6 text-sm font-bold`}>B:</td>
          <td className={B} />
        </tr>
      </tbody>
    </table>
  );
}

function TimeOut({ lado, casillas }: { lado: string; casillas: string[] }) {
  return (
    <table className={`border-collapse ${G} flex-1`}>
      <thead>
        <tr>
          <th colSpan={casillas.length + 1} className={B}>Team Time-Out</th>
        </tr>
      </thead>
      <tbody>
        <tr className="h-6">
          <td className={`${B} w-6 text-sm font-bold`}>{lado}:</td>
          {casillas.map((c) => (
            <td key={c} className={`${B} align-top text-[7px] font-bold`}>
              {c}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function ConteoGoles() {
  const fila = (desde: number) => Array.from({ length: 25 }, (_, i) => desde + i);
  return (
    <table className="border-collapse w-full table-fixed text-center text-[9px]">
      <tbody>
        {[1, 26].map((desde) => (
          <tr key={desde}>
            {fila(desde).map((n, i) => (
              // Del 18 al 25 va remarcado, como en el Excel.
              <td
                key={n}
                className={`${B} ${i >= 17 ? "bg-black/[0.06] font-bold" : ""}`}
              >
                {n}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TablaEquipo({
  letra,
  jugadores,
  oficiales,
  excl,
}: {
  letra: string;
  jugadores: Jugador[];
  oficiales: string[];
  /** 1' en grupos, 2' en la fase final. */
  excl: string;
}) {
  const ordenados = [...jugadores].sort((a, b) =>
    compararCamiseta(a.numero_camiseta, b.numero_camiseta),
  );
  const filas = Math.max(FILAS_JUGADORES, ordenados.length);
  const celda = `${B} w-[22px]`;

  return (
    <table className={`border-collapse ${G} w-full table-fixed`}>
      <colgroup>
        <col className="w-8" />
        <col />
        {Array.from({ length: 8 }, (_, i) => (
          <col key={i} className="w-[22px]" />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th rowSpan={2} className={B}>No.</th>
          <th rowSpan={2} className={`${B} text-sm`}>Equipo {letra}</th>
          <th colSpan={5} className={`${B} border-r-2`}>Faltas</th>
          <th colSpan={3} className={B}>Goles</th>
        </tr>
        <tr className="text-[8px] font-normal">
          <th className={celda}>A</th>
          <th className={celda}>{excl}</th>
          <th className={celda}>{excl}</th>
          <th className={celda}>{excl}+D</th>
          <th className={`${celda} border-r-2`}>D</th>
          <th className={celda}>1° t</th>
          <th className={celda}>2° t</th>
          <th className={celda}>Tot.</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: filas }, (_, i) => {
          const j = ordenados[i];
          return (
            <tr key={i} className="h-[17px]">
              {/* El número va en blanco: la mesa lo escribe a mano con el que
                  traiga cada jugador ese día, como en la planilla de Excel. */}
              <td className={B} />
              <td className={`${B} truncate px-1 text-[11px]`}>{j?.nombre ?? ""}</td>
              <td className={B} />
              <td className={B} />
              <td className={B} />
              <td className={B} />
              <td className={`${B} border-r-2`} />
              <td className={B} />
              <td className={B} />
              <td className={B} />
            </tr>
          );
        })}
        {FILAS_OFICIALES.map((of, i) => (
          <tr key={of} className="h-[17px]">
            <td className={`${B} text-center font-bold`}>{of}</td>
            <td colSpan={9} className={`${B} truncate px-1 text-[11px]`}>
              {oficiales[i] ?? ""}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Personal({ titulo, nombres }: { titulo: string; nombres: (string | undefined)[] }) {
  return (
    <table className={`border-collapse ${G} w-full table-fixed`}>
      <colgroup>
        <col className="w-20" />
        <col />
        <col />
      </colgroup>
      <tbody>
        <tr>
          <th rowSpan={2} className={`${B} text-[11px]`}>{titulo}</th>
          <th className={B}>Nombres</th>
          <th className={B}>Firmas</th>
        </tr>
        <tr>
          <td className={`${B} p-0`}>
            {[0, 1].map((i) => (
              <div key={i} className="h-5 truncate border-b border-black px-1 text-[11px] leading-5 last:border-b-0">
                {nombres[i] ?? ""}
              </div>
            ))}
          </td>
          <td className={`${B} p-0`}>
            <div className="h-5 border-b border-black" />
            <div className="h-5" />
          </td>
        </tr>
      </tbody>
    </table>
  );
}
