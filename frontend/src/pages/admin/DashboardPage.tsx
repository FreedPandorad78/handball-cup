import { Link } from "react-router-dom";
import { inscripcionesApi, type ConfigInscripcion, type InscripcionResumen } from "../../api/inscripcionesApi";
import { partidosApi } from "../../api/partidosApi";
import type { Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { CATEGORIAS, categoriaLabel } from "../../lib/categories";
import { diasEntre, formatFechaSinAnio, hoyLocal } from "../../lib/format";

/**
 * Inicio del organizador: primero lo que necesita atención, después cómo van
 * las inscripciones por categoría y los partidos de hoy. Todo sale de
 * endpoints que ya existían; si uno falla, el resto del panel se muestra igual.
 */

interface Datos {
  config: ConfigInscripcion | null;
  inscripciones: InscripcionResumen[] | null;
  partidos: Partido[] | null;
}

const valor = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

export function DashboardPage() {
  const { data, loading, error, reload } = useAsync<Datos>(async () => {
    const [config, inscripciones, partidos] = await Promise.allSettled([
      inscripcionesApi.config(),
      inscripcionesApi.list(),
      partidosApi.list(),
    ]);
    const datos = { config: valor(config), inscripciones: valor(inscripciones), partidos: valor(partidos) };
    if (!datos.config && !datos.inscripciones && !datos.partidos) throw new Error("No se pudo cargar el panel.");
    return datos;
  }, []);

  if (loading) return <LoadingState label="Cargando el panel…" />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const hoy = hoyLocal();
  const inscripciones = data.inscripciones ?? [];
  const partidos = data.partidos ?? [];
  const deHoy = partidos
    .filter((p) => p.fecha === hoy)
    .sort((a, b) => a.hora.localeCompare(b.hora));
  const proximos = partidos
    .filter((p) => p.fecha > hoy && p.estado === "PROGRAMADO")
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));

  return (
    <div className="space-y-7">
      <Encabezado hoy={hoy} deHoy={deHoy} proximos={proximos} />
      <Pendientes inscripciones={data.inscripciones} deHoy={deHoy} />
      {data.inscripciones && <AvanceInscripciones config={data.config} inscripciones={inscripciones} />}
      {data.partidos && <PartidosDeHoy deHoy={deHoy} proximos={proximos} />}
    </div>
  );
}

function Encabezado({ hoy, deHoy, proximos }: { hoy: string; deHoy: Partido[]; proximos: Partido[] }) {
  let estado = "";
  if (deHoy.length > 0) estado = deHoy.some((p) => p.estado === "EN_CURSO") ? "Hay partidos en juego" : "Hoy hay partidos";
  else if (proximos.length > 0) {
    const dias = diasEntre(hoy, proximos[0].fecha);
    estado = dias === 1 ? "Mañana hay partidos" : `Faltan ${dias} días para el próximo partido`;
  }
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <h1 className="heading text-4xl text-navy">Inicio</h1>
      {estado && <p className="text-sm font-semibold text-gold-dark">{estado}</p>}
    </div>
  );
}

function Pendientes({ inscripciones, deHoy }: { inscripciones: InscripcionResumen[] | null; deHoy: Partido[] }) {
  const porRevisar = inscripciones?.filter((i) => i.estado === "ENVIADA").length ?? 0;
  const conAlertas = inscripciones?.filter((i) => (i.alertas ?? 0) > 0 && i.estado !== "APROBADA").length ?? 0;
  const sinMesa = deHoy.filter((p) => p.estado === "PROGRAMADO" && p.planilleros.length === 0).length;
  const esperando = inscripciones?.filter((i) => i.estado === "OBSERVADA").length ?? 0;

  const tarjetas = [
    { n: porRevisar, texto: porRevisar === 1 ? "inscripción por revisar" : "inscripciones por revisar", to: "/admin/inscripciones?estado=ENVIADA", urgente: true },
    { n: conAlertas, texto: conAlertas === 1 ? "inscripción con documento repetido" : "inscripciones con documentos repetidos", to: "/admin/inscripciones", urgente: true },
    { n: sinMesa, texto: sinMesa === 1 ? "partido de hoy sin planillero" : "partidos de hoy sin planillero", to: "/admin/partidos", urgente: true },
    { n: esperando, texto: esperando === 1 ? "corrección esperando al entrenador" : "correcciones esperando al entrenador", to: "/admin/inscripciones?estado=OBSERVADA", urgente: false },
  ].filter((t) => t.n > 0);

  return (
    <section aria-labelledby="pendientes">
      <h2 id="pendientes" className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
        Para atender
      </h2>
      {tarjetas.length === 0 ? (
        <Card className="p-4 text-sm text-navy/70">Todo al día: no hay nada pendiente.</Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tarjetas.map((t) => (
            <Link
              key={t.texto}
              to={t.to}
              className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <Card
                className={`flex h-full items-center gap-3 p-4 transition-transform hover:-translate-y-0.5 ${
                  t.urgente ? "border-l-4 border-gold" : ""
                }`}
              >
                <span className="heading text-4xl leading-none text-navy">{t.n}</span>
                <span className="min-w-0 flex-1 text-sm text-navy/80">{t.texto}</span>
                <span aria-hidden="true" className="text-navy/40">→</span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function AvanceInscripciones({ config, inscripciones }: { config: ConfigInscripcion | null; inscripciones: InscripcionResumen[] }) {
  const filas = CATEGORIAS.map((c) => {
    const de = inscripciones.filter((i) => i.categoria === c);
    return {
      categoria: c,
      total: de.length,
      aprobadas: de.filter((i) => i.estado === "APROBADA").length,
      revision: de.filter((i) => i.estado === "ENVIADA").length,
      llenando: de.filter((i) => i.estado === "BORRADOR" || i.estado === "OBSERVADA").length,
    };
  });
  const aprobadas = filas.reduce((s, f) => s + f.aprobadas, 0);
  return (
    <section aria-labelledby="avance">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="avance" className="text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
          Inscripciones
        </h2>
        {config && (
          <Link to="/admin/inscripciones" className="flex items-center gap-2 text-sm font-semibold text-navy hover:underline">
            <span
              aria-hidden="true"
              className={`inline-block h-2.5 w-2.5 rounded-full ${config.abiertas ? "bg-emerald-500" : "bg-red-500"}`}
            />
            {config.abiertas ? "Abiertas" : "Cerradas"}
          </Link>
        )}
      </div>
      {/* Solo conteos: no hay una meta de equipos por categoría, así que una
          barra de avance no tenía contra qué compararse. */}
      <Card className="overflow-hidden p-0">
        {/* Anchos fijos: en un celular chico los títulos bajan a 2 líneas en vez de cortarse. */}
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-navy/10 text-[11px] leading-tight text-navy/60 sm:text-xs">
              <th scope="col" className="w-[37%] px-3 py-2 text-left font-semibold sm:px-4">Categoría</th>
              <th scope="col" className="px-1 py-2 text-center font-semibold">Aprobadas</th>
              <th scope="col" className="px-1 py-2 text-center font-semibold">En revisión</th>
              <th scope="col" className="px-1 py-2 pr-3 text-center font-semibold sm:pr-4">Sin terminar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {filas.map((f) => (
              <tr key={f.categoria}>
                <th scope="row" className="break-words px-3 py-3 text-left font-semibold text-navy sm:px-4">
                  {categoriaLabel(f.categoria)}
                </th>
                <Cifra n={f.aprobadas} fuerte />
                <Cifra n={f.revision} />
                <Cifra n={f.llenando} ultima />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-navy/50">
        {aprobadas} {aprobadas === 1 ? "equipo aprobado" : "equipos aprobados"} en total. Los aprobados ya
        pueden ir al fixture.
      </p>
    </section>
  );
}

function Cifra({ n, fuerte = false, ultima = false }: { n: number; fuerte?: boolean; ultima?: boolean }) {
  return (
    <td
      className={`px-1 py-3 text-center tabular-nums ${ultima ? "pr-3 sm:pr-4" : ""} ${
        n === 0 ? "text-navy/30" : fuerte ? "heading text-xl text-navy" : "font-semibold text-navy"
      }`}
    >
      {n}
    </td>
  );
}

function FilaPartido({ p, conFecha = false }: { p: Partido; conFecha?: boolean }) {
  const enVivo = p.estado === "EN_CURSO";
  const sinMesa = p.estado === "PROGRAMADO" && p.planilleros.length === 0;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
      <span className="shrink-0 text-sm font-semibold text-navy sm:w-20">
        {conFecha ? `${formatFechaSinAnio(p.fecha)} ` : ""}
        {p.hora.slice(0, 5)}
      </span>
      {/* En el celular los equipos van en su propia línea: si no, los nombres quedaban en una columna de letras. */}
      <span translate="no" className="order-last min-w-0 basis-full break-words text-sm text-navy sm:order-none sm:flex-1 sm:basis-auto">
        {p.equipo_local?.nombre ?? "Por definir"} <span className="text-navy/40">vs</span>{" "}
        {p.equipo_visitante?.nombre ?? "Por definir"}
      </span>
      <span className="flex-1 text-xs text-navy/50 sm:flex-none">{categoriaLabel(p.categoria)}</span>
      {enVivo && (
        <span className="whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">En vivo</span>
      )}
      {p.estado === "FINALIZADO" && (
        <span className="whitespace-nowrap rounded-full bg-navy/10 px-2 py-0.5 text-xs font-semibold text-navy/70">Finalizado</span>
      )}
      {sinMesa && (
        <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          Sin planillero
        </span>
      )}
    </li>
  );
}

function PartidosDeHoy({ deHoy, proximos }: { deHoy: Partido[]; proximos: Partido[] }) {
  const titulo = deHoy.length > 0 ? `Hoy · ${deHoy.length} ${deHoy.length === 1 ? "partido" : "partidos"}` : "Próximos partidos";
  const lista = deHoy.length > 0 ? deHoy : proximos.slice(0, 5);
  return (
    <section aria-labelledby="partidos-hoy">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="partidos-hoy" className="text-xs font-bold uppercase tracking-[0.2em] text-navy/60">
          {titulo}
        </h2>
        <Link to="/admin/partidos" className="text-sm font-semibold text-navy hover:underline">
          Ver todos →
        </Link>
      </div>
      {lista.length === 0 ? (
        <Card className="p-4 text-sm text-navy/70">
          Todavía no hay partidos programados. Se crean en <Link to="/admin/fixture" className="font-semibold underline">Fixture</Link>.
        </Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-navy/5">
            {lista.map((p) => (
              <FilaPartido key={p.id} p={p} conFecha={deHoy.length === 0} />
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
