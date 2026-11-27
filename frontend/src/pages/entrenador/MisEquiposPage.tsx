import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import { estadisticasApi } from "../../api/estadisticasApi";
import { inscripcionesApi, type InscripcionResumen } from "../../api/inscripcionesApi";
import { partidosApi } from "../../api/partidosApi";
import type { Partido, PosicionFila } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { EnlaceGuiaEntrenador } from "../../components/guia/EnlaceGuiaEntrenador";
import { categoriaLabel, categoriaOptions, type Categoria } from "../../lib/categories";
import { formatFechaSinAnio } from "../../lib/format";
import { ESTADO_INSCRIPCION, resumenProgreso } from "../../lib/inscripcion";

/**
 * Panel del entrenador: cada equipo con UN próximo paso claro. Ya aprobado,
 * muestra lo que le sirve en el torneo: su próximo partido, cómo va en el
 * grupo y si le faltan números de camiseta.
 */

const boton =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-navy";

/** Lo que sabemos del torneo para los equipos aprobados (puede faltar: el panel sigue). */
interface Torneo {
  partidos: Partido[];
  posiciones: PosicionFila[];
}

function Cabecera({ inscripcion }: { inscripcion: InscripcionResumen }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 translate="no" className="heading break-words text-2xl text-navy">{inscripcion.nombre_equipo}</h2>
        <p className="text-sm text-navy/60">{categoriaLabel(inscripcion.categoria)}</p>
      </div>
      <EstadoInscripcionBadge estado={inscripcion.estado} />
    </div>
  );
}

/** Equipo todavía inscribiéndose: un solo próximo paso. */
function TarjetaInscripcion({ inscripcion }: { inscripcion: InscripcionResumen }) {
  const { porcentaje, texto } = resumenProgreso(inscripcion);
  const enCurso = inscripcion.editable;
  const observada = inscripcion.estado === "OBSERVADA";
  const siguiente = enCurso && inscripcion.faltantes.length > 0 ? inscripcion.faltantes[0] : null;
  return (
    <Card className="p-4 sm:p-5">
      <Cabecera inscripcion={inscripcion} />

      {observada && inscripcion.observacion ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">La organización dice: </span>
          {inscripcion.observacion}
        </div>
      ) : (
        <p className="mt-2 text-sm text-navy/70">{ESTADO_INSCRIPCION[inscripcion.estado].descripcion}</p>
      )}

      {enCurso && (
        <div className="mt-3">
          <div
            className="h-2 overflow-hidden rounded-full bg-navy/10"
            role="progressbar"
            aria-valuenow={porcentaje}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Avance de ${inscripcion.nombre_equipo}`}
          >
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${porcentaje}%` }} />
          </div>
          <p className="mt-1 text-xs text-navy/60">{texto}</p>
          {siguiente && (
            <p className="mt-2 text-sm text-navy">
              <span className="font-semibold">Próximo paso:</span> {siguiente}
            </p>
          )}
        </div>
      )}

      <Link
        to={`/entrenador/equipos/${inscripcion.id}`}
        className={`mt-4 ${boton} ${enCurso ? "bg-gold text-navy hover:bg-gold-dark" : "border border-navy/25 text-navy hover:bg-navy/5"}`}
      >
        {enCurso ? (observada ? "Corregir" : "Continuar") : "Ver inscripción"}
      </Link>
    </Card>
  );
}

function rival(p: Partido, equipoId: number): string {
  const otro = p.equipo_local_id === equipoId ? p.equipo_visitante : p.equipo_local;
  return otro?.nombre ?? "Por definir";
}

/** Equipo ya en el torneo: próximo partido, grupo y números de camiseta. */
function TarjetaAprobada({ inscripcion, torneo }: { inscripcion: InscripcionResumen; torneo: Torneo | null }) {
  const equipoId = inscripcion.equipo_id as number;
  const { data: camisetas } = useAsync(
    () => inscripcionesApi.camisetas(inscripcion.id).catch(() => null),
    [inscripcion.id],
  );
  const sinNumero = camisetas?.jugadores.filter((j) => j.numero_camiseta == null).length ?? 0;

  const suyos = (torneo?.partidos ?? [])
    .filter((p) => p.equipo_local_id === equipoId || p.equipo_visitante_id === equipoId)
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const pendientes = suyos.filter((p) => p.estado !== "FINALIZADO");
  const proximo = pendientes[0];

  const fila = torneo?.posiciones.find((f) => f.equipo_id === equipoId);
  const delGrupo = fila ? torneo!.posiciones.filter((f) => f.grupo === fila.grupo && f.categoria === fila.categoria) : [];
  const puesto = fila ? delGrupo.indexOf(fila) + 1 : 0;

  return (
    <Card className="p-4 sm:p-5">
      <Cabecera inscripcion={inscripcion} />

      <div className="mt-4 rounded-xl bg-navy p-4 text-cream">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
          {proximo?.estado === "EN_CURSO" ? "Jugando ahora" : "Próximo partido"}
        </p>
        {proximo ? (
          <>
            <p className="mt-1 text-lg font-semibold">
              vs <span translate="no">{rival(proximo, equipoId)}</span>
            </p>
            <p className="text-sm text-cream/80">
              {[formatFechaSinAnio(proximo.fecha), proximo.hora.slice(0, 5), proximo.cancha].filter(Boolean).join(" · ")}
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-cream/80">
            {suyos.length > 0 ? "Ya jugó todos sus partidos programados." : "Todavía no hay partidos programados. Aparecerán aquí."}
          </p>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-cream p-3">
          <dt className="text-xs text-navy/60">{fila ? `Grupo ${fila.grupo}` : "Grupo"}</dt>
          <dd className="heading text-2xl text-navy">{fila && fila.pj > 0 ? `${puesto}.º` : "—"}</dd>
          <dd className="text-xs text-navy/60">{fila && fila.pj > 0 ? `${fila.pts} pts · ${fila.pj} jugados` : "Aún no juega"}</dd>
        </div>
        <div className="rounded-xl bg-cream p-3">
          <dt className="text-xs text-navy/60">Partidos por jugar</dt>
          <dd className="heading text-2xl text-navy">{torneo ? pendientes.length : "—"}</dd>
          <dd className="text-xs text-navy/60">{suyos.length} en total</dd>
        </div>
      </dl>

      {pendientes.length > 1 && (
        <ul className="mt-3 divide-y divide-navy/5 rounded-xl border border-navy/10 text-sm">
          {pendientes.slice(1, 4).map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-x-3 px-3 py-2">
              <span translate="no" className="min-w-0 break-words text-navy">vs {rival(p, equipoId)}</span>
              <span className="text-navy/60">
                {formatFechaSinAnio(p.fecha)} · {p.hora.slice(0, 5)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {sinNumero > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {sinNumero === 1 ? "1 jugador todavía no tiene número de camiseta." : `${sinNumero} jugadores todavía no tienen número de camiseta.`}
        </p>
      )}

      <Link
        to={`/entrenador/equipos/${inscripcion.id}`}
        className={`mt-4 ${boton} ${sinNumero > 0 ? "bg-gold text-navy hover:bg-gold-dark" : "border border-navy/25 text-navy hover:bg-navy/5"}`}
      >
        {sinNumero > 0 ? "Poner números de camiseta" : "Ver plantel y números"}
      </Link>
    </Card>
  );
}

function NuevoEquipo({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    const faltan: Record<string, string> = {};
    if (nombre.trim().length < 2) faltan.nombre_equipo = "Escribe el nombre del equipo.";
    if (!categoria) faltan.categoria = "Elige la categoría.";
    setErrores(faltan);
    setError(null);
    if (Object.keys(faltan).length) return;
    setGuardando(true);
    try {
      const nueva = await inscripcionesApi.create({ nombre_equipo: nombre.trim(), categoria: categoria as Categoria });
      navigate(`/entrenador/equipos/${nueva.id}?paso=jugadores`);
    } catch (err) {
      setErrores(getErrorDetails(err));
      setError(getErrorMessage(err));
      setGuardando(false);
    }
  };

  return (
    <Modal open title="Inscribir un equipo" onClose={onClose}>
      <form onSubmit={crear} className="space-y-4" noValidate>
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}
        <Input
          label="Nombre del equipo"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej.: Club Halcones"
          error={errores.nombre_equipo}
        />
        <Select
          label="Categoría"
          options={categoriaOptions()}
          placeholder="Elige…"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as Categoria)}
          error={errores.categoria}
        />
        <p className="text-xs text-navy/60">
          Si tienes equipos en varias categorías, inscribe cada uno por separado.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" loading={guardando}>
            Crear y seguir
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function MisEquiposPage() {
  const [creando, setCreando] = useState(false);
  const { data, loading, error, reload } = useAsync(async () => {
    const [inscripciones, estado] = await Promise.all([
      inscripcionesApi.list(),
      inscripcionesApi.estado(),
    ]);
    // Partidos y posiciones solo si hay equipos ya en el torneo. Si fallan, el
    // panel se muestra igual, sin esos datos.
    const aprobadas = inscripciones.filter((i) => i.estado === "APROBADA" && i.equipo_id);
    let torneo: Torneo | null = null;
    if (aprobadas.length > 0) {
      const categorias = [...new Set(aprobadas.map((i) => i.categoria))];
      torneo = await Promise.all([
        partidosApi.list(),
        Promise.all(categorias.map((c) => estadisticasApi.posiciones(c))).then((l) => l.flat()),
      ])
        .then(([partidos, posiciones]) => ({ partidos, posiciones }))
        .catch(() => null);
    }
    return { inscripciones, abiertas: estado.abiertas, torneo };
  }, []);

  if (loading) return <LoadingState label="Cargando tus equipos…" />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const { inscripciones, abiertas, torneo } = data;
  const nombre = inscripciones[0]?.delegado_nombre?.split(" ")[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="heading text-3xl text-navy">{nombre ? `Hola, ${nombre}` : "Mis equipos"}</h1>
        <p className="mt-1 text-sm text-navy/70">
          {inscripciones.some((i) => i.estado === "APROBADA")
            ? "Así van tus equipos."
            : "Lo que llenes se guarda solo: puedes seguir otro día."}
        </p>
        <div className="mt-3">
          <EnlaceGuiaEntrenador texto="¿Dudas? Mira la guía paso a paso" />
        </div>
      </div>

      {inscripciones.length === 0 ? (
        <Card className="p-6 text-center">
          <h2 className="heading text-2xl text-navy">Todavía no has inscrito equipos</h2>
          {abiertas ? (
            <>
              <p className="mt-1 text-sm text-navy/70">Empieza con el nombre del equipo y la categoría.</p>
              <Button size="lg" className="mt-4 w-full sm:w-auto" onClick={() => setCreando(true)}>
                Inscribir mi primer equipo
              </Button>
            </>
          ) : (
            <p className="mt-1 text-sm text-navy/70">Las inscripciones están cerradas en este momento.</p>
          )}
        </Card>
      ) : (
        <>
          <div className="space-y-4">
            {inscripciones.map((i) =>
              i.estado === "APROBADA" && i.equipo_id ? (
                <TarjetaAprobada key={i.id} inscripcion={i} torneo={torneo} />
              ) : (
                <TarjetaInscripcion key={i.id} inscripcion={i} />
              ),
            )}
          </div>
          {abiertas ? (
            <Button variant="outline" size="lg" fullWidth onClick={() => setCreando(true)}>
              + Inscribir otro equipo
            </Button>
          ) : (
            <p className="text-center text-sm text-navy/60">
              Las inscripciones de equipos nuevos están cerradas.
            </p>
          )}
        </>
      )}

      {creando && <NuevoEquipo onClose={() => setCreando(false)} />}
    </div>
  );
}
