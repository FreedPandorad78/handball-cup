import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import { inscripcionesApi, type InscripcionResumen } from "../../api/inscripcionesApi";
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
import { ESTADO_INSCRIPCION, MIN_JUGADORES, resumenProgreso } from "../../lib/inscripcion";

function TarjetaEquipo({ inscripcion }: { inscripcion: InscripcionResumen }) {
  const { porcentaje, texto } = resumenProgreso(inscripcion);
  const enCurso = inscripcion.editable;
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="heading truncate text-2xl text-navy">{inscripcion.nombre_equipo}</h2>
          <p className="text-sm text-navy/60">{categoriaLabel(inscripcion.categoria)}</p>
        </div>
        <EstadoInscripcionBadge estado={inscripcion.estado} />
      </div>

      <p className="mt-2 text-sm text-navy/70">{ESTADO_INSCRIPCION[inscripcion.estado].descripcion}</p>

      {inscripcion.estado === "OBSERVADA" && inscripcion.observacion && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">La organización dice: </span>
          {inscripcion.observacion}
        </div>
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
        </div>
      )}

      <Link
        to={`/entrenador/equipos/${inscripcion.id}`}
        className={`mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-navy ${
          enCurso ? "bg-gold text-navy hover:bg-gold-dark" : "border border-navy/25 text-navy hover:bg-navy/5"
        }`}
      >
        {enCurso ? (inscripcion.estado === "OBSERVADA" ? "Corregir" : "Continuar") : "Ver inscripción"}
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
    return { inscripciones, abiertas: estado.abiertas };
  }, []);

  if (loading) return <LoadingState label="Cargando tus equipos…" />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const { inscripciones, abiertas } = data;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="heading text-3xl text-navy">Mis equipos</h1>
        <p className="mt-1 text-sm text-navy/70">
          Inscribe cada equipo con sus jugadores (mínimo {MIN_JUGADORES}), tu cuerpo técnico y las
          fotos de todos. Lo que vas llenando queda guardado: puedes seguir otro día.
        </p>
        <div className="mt-3">
          <EnlaceGuiaEntrenador texto="¿Dudas? Mira la guía paso a paso" />
        </div>
      </div>

      {inscripciones.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-4xl" aria-hidden="true">🤾</p>
          <h2 className="heading mt-2 text-2xl text-navy">Todavía no has inscrito equipos</h2>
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
            {inscripciones.map((i) => (
              <TarjetaEquipo key={i.id} inscripcion={i} />
            ))}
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
