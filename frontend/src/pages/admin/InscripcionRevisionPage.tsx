import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getErrorMessage } from "../../api/client";
import {
  inscripcionesApi,
  type AlertaInscripcion,
  type Inscripcion,
  type Persona,
  type TipoFoto,
  type TipoPersona,
} from "../../api/inscripcionesApi";
import { useAsync } from "../../hooks/useAsync";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { useDialogo } from "../../components/ui/useDialogo";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { useFotoUrl } from "../../components/inscripcion/FotoPersona";
import { PersonaModal, type ModoPersona } from "../../components/inscripcion/PersonaModal";
import { InscripcionEquipoPage } from "../entrenador/InscripcionEquipoPage";
import { categoriaLabel } from "../../lib/categories";
import { cn } from "../../lib/cn";
import {
  enlaceWhatsApp,
  formatoFecha,
  numeroWhatsApp,
  personasDe,
  TIPO_DOCUMENTO_LABEL,
  fotosDe,
  tieneFoto,
} from "../../lib/inscripcion";

const GRUPOS: [string, TipoPersona][] = [
  ["Jugadores", "JUGADOR"],
  ["Entrenador", "ENTRENADOR"],
  ["Asistentes técnicos", "ASISTENTE"],
];

const TITULO_FOTO: Record<TipoFoto, string> = { cara: "Cara", documento: "Documento", reverso: "Documento (atrás)" };

function fechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
}

// --- Fotos en grande -----------------------------------------------------------

function FotoCargada({ inscripcionId, persona, tipo }: { inscripcionId: number; persona: Persona; tipo: TipoFoto }) {
  const { url, fallo } = useFotoUrl(inscripcionId, persona, tipo);
  const [grande, setGrande] = useState(false);
  const titulo = `${TITULO_FOTO[tipo]} de ${persona.nombre}`;
  if (fallo) return <p className="p-3 text-xs text-red-700">No se pudo cargar la foto. Recarga la página.</p>;
  if (!url) {
    return (
      <span className="flex h-full items-center justify-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setGrande(true)}
        className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        aria-label={`Ver en grande: ${titulo}`}
      >
        <img src={url} alt={titulo} className="h-full w-full object-contain" />
      </button>
      {grande && (
        <Modal open title={titulo} onClose={() => setGrande(false)}>
          <img src={url} alt={titulo} className="max-h-[75vh] w-full object-contain" />
        </Modal>
      )}
    </>
  );
}

function FotoRevision({ inscripcionId, persona, tipo }: { inscripcionId: number; persona: Persona; tipo: TipoFoto }) {
  const tiene = tieneFoto(persona, tipo);
  return (
    <figure>
      <figcaption className="mb-1 text-xs font-semibold text-navy/60">{TITULO_FOTO[tipo]}</figcaption>
      <div
        className={cn(
          "h-40 overflow-hidden rounded-lg border bg-navy/5 sm:h-48",
          tiene ? "border-navy/10" : "border-dashed border-amber-400",
        )}
      >
        {tiene ? (
          <FotoCargada inscripcionId={inscripcionId} persona={persona} tipo={tipo} />
        ) : (
          <p className="flex h-full items-center justify-center text-sm font-semibold text-amber-700">Falta la foto</p>
        )}
      </div>
    </figure>
  );
}

// --- Una persona -----------------------------------------------------------------

function PersonaRevision({
  inscripcion,
  persona,
  alertas,
  enRevision,
  nota,
  onNota,
  onEditar,
}: {
  inscripcion: Inscripcion;
  persona: Persona;
  alertas: AlertaInscripcion[];
  enRevision: boolean;
  /** undefined = sin marcar; string (aunque vacío) = marcada para corregir. */
  nota: string | undefined;
  onNota: (nota: string | undefined) => void;
  onEditar: () => void;
}) {
  const marcada = nota !== undefined;
  return (
    <li
      className={cn(
        "rounded-xl border bg-white p-4",
        marcada ? "border-amber-400 ring-2 ring-amber-200" : "border-navy/10",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-navy">
            {persona.numero_camiseta != null && (
              <span className="mr-2 text-gold-dark">#{persona.numero_camiseta}</span>
            )}
            {persona.nombre}
          </p>
          <p className="text-sm text-navy/70">
            {TIPO_DOCUMENTO_LABEL[persona.tipo_documento]} <strong>{persona.numero_documento}</strong>
          </p>
          <p className="text-sm text-navy/70">
            Nació el {formatoFecha(persona.fecha_nacimiento)} · {persona.edad} años
          </p>
        </div>
        {enRevision && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={onEditar}>
              Editar
            </Button>
            <Button
              size="sm"
              variant={marcada ? "secondary" : "outline"}
              onClick={() => onNota(marcada ? undefined : "")}
            >
              {marcada ? "Quitar marca" : "Marcar para corregir"}
            </Button>
          </div>
        )}
      </div>

      {alertas.map((a) => (
        <p key={a.otra_inscripcion_id} className="mt-2 rounded bg-red-50 px-2 py-1 text-sm text-red-800">
          ⚠ {a.mensaje}{" "}
          <Link to={`/admin/inscripciones/${a.otra_inscripcion_id}`} className="font-semibold underline">
            Ver ese equipo
          </Link>
        </p>
      ))}
      {persona.observacion && (
        <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-sm text-amber-900">
          <span className="font-semibold">{enRevision ? "En la revisión anterior se pidió: " : "Se le pidió: "}</span>
          {persona.observacion}
        </p>
      )}

      <div className={cn("mt-3 grid gap-3", persona.pide_reverso ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>
        {fotosDe(persona).map((t) => (
          <FotoRevision key={t} inscripcionId={inscripcion.id} persona={persona} tipo={t} />
        ))}
      </div>

      {marcada && (
        <label className="mt-3 block">
          <span className="text-sm font-semibold text-navy">¿Qué debe corregir de {persona.nombre}?</span>
          <textarea
            className="mt-1 w-full rounded-lg border border-navy/20 p-2 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/40"
            rows={2}
            maxLength={500}
            value={nota}
            onChange={(e) => onNota(e.target.value)}
            placeholder="Ej.: La foto del documento está borrosa, no se lee la fecha."
          />
        </label>
      )}
    </li>
  );
}

// --- Pedir corrección ------------------------------------------------------------

function PedirCorreccion({
  inscripcion,
  notas,
  onCerrar,
  onHecho,
}: {
  inscripcion: Inscripcion;
  notas: Record<number, string>;
  onCerrar: () => void;
  onHecho: () => Promise<void>;
}) {
  const [general, setGeneral] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const marcadas = inscripcion.personas.filter((p) => notas[p.id] !== undefined);
  const sinTexto = marcadas.filter((p) => !notas[p.id].trim());

  const enviar = async () => {
    setError(null);
    if (sinTexto.length > 0) {
      setError(`Escribe qué debe corregir ${sinTexto.map((p) => p.nombre).join(", ")}.`);
      return;
    }
    if (!general.trim() && marcadas.length === 0) {
      setError("Escribe qué tiene que corregir el entrenador.");
      return;
    }
    setEnviando(true);
    try {
      await inscripcionesApi.observar(inscripcion.id, {
        observacion: general.trim() || null,
        personas: marcadas.map((p) => ({ id: p.id, observacion: notas[p.id].trim() })),
      });
      await onHecho();
    } catch (err) {
      setError(getErrorMessage(err));
      setEnviando(false);
    }
  };

  return (
    <Modal open title="Pedir corrección al entrenador" onClose={onCerrar}>
      <div className="space-y-4">
        <p className="text-sm text-navy/70">
          La inscripción vuelve a {inscripcion.delegado_nombre ?? "el entrenador"} con estas notas. Cuando la
          corrija, la reenvía y te aparece otra vez en revisión.
        </p>
        <label className="block">
          <span className="text-sm font-semibold text-navy">Mensaje general (opcional si marcaste personas)</span>
          <textarea
            className="mt-1 w-full rounded-lg border border-navy/20 p-2 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/40"
            rows={3}
            maxLength={1000}
            value={general}
            onChange={(e) => setGeneral(e.target.value)}
            placeholder="Ej.: Revisa las fotos marcadas y vuelve a enviarla."
          />
        </label>
        {marcadas.length > 0 && (
          <div>
            <p className="text-sm font-semibold text-navy">Personas marcadas ({marcadas.length})</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-navy/80">
              {marcadas.map((p) => (
                <li key={p.id}>
                  <strong>{p.nombre}:</strong>{" "}
                  {notas[p.id].trim() || <span className="text-red-700">falta escribir qué corregir</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button variant="secondary" loading={enviando} onClick={enviar}>
            Devolver al entrenador
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// --- Página ------------------------------------------------------------------------

function avisoWhatsApp(inscripcion: Inscripcion): string | null {
  const numero = numeroWhatsApp(inscripcion.delegado_telefono);
  const saludo = `Hola${inscripcion.delegado_nombre ? ` ${inscripcion.delegado_nombre.split(" ")[0]}` : ""}`;
  const panel = `${window.location.origin}/entrenador`;
  const mensaje =
    inscripcion.estado === "APROBADA"
      ? `${saludo}, ¡la inscripción de ${inscripcion.nombre_equipo} (${categoriaLabel(inscripcion.categoria)}) fue aprobada! Ya son parte del Medellín Handball Cup.`
      : `${saludo}, revisamos la inscripción de ${inscripcion.nombre_equipo} y hay que corregir algo. Entra a ${panel} para ver qué y vuelve a enviarla.`;
  return enlaceWhatsApp(mensaje, numero);
}

export function InscripcionRevisionPage() {
  const id = Number(useParams().id);
  const { data: inscripcion, loading, error, reload, refrescar } = useAsync(
    () => inscripcionesApi.get(id),
    [id],
  );
  const { confirmar, pedirTexto, dialogo } = useDialogo();
  const [notas, setNotas] = useState<Record<number, string>>({});
  const [pidiendo, setPidiendo] = useState(false);
  const [aprobando, setAprobando] = useState(false);
  const [modal, setModal] = useState<ModoPersona | null>(null);
  const [alerta, setAlerta] = useState<AlertState | null>(null);

  if (loading) return <LoadingState label="Cargando la inscripción…" />;
  if (error || !inscripcion) {
    return (
      <ErrorState
        message={error ?? undefined}
        onRetry={reload}
        volverA="/admin/inscripciones"
        volverLabel="Volver a inscripciones"
      />
    );
  }

  const enRevision = inscripcion.estado === "ENVIADA";
  const alertas = inscripcion.alertas ?? [];
  const marcadas = Object.keys(notas).length;
  const jugadores = personasDe(inscripcion.personas, "JUGADOR").length;
  const whatsapp = avisoWhatsApp(inscripcion);

  const ponerNota = (personaId: number, nota: string | undefined) =>
    setNotas((n) => {
      const copia = { ...n };
      if (nota === undefined) delete copia[personaId];
      else copia[personaId] = nota;
      return copia;
    });

  const aprobar = async () => {
    const ok = await confirmar({
      titulo: `¿Aprobar ${inscripcion.nombre_equipo}?`,
      mensaje: (
        <div className="space-y-2">
          <p>
            Se crea el equipo en {categoriaLabel(inscripcion.categoria)} con sus {jugadores} jugadores. El
            público verá el nombre del equipo y el nombre y número de cada jugador; los documentos y las
            fotos siguen siendo privados.
          </p>
          {alertas.length > 0 && (
            <p className="font-semibold text-red-700">
              Ojo: hay {alertas.length} documento{alertas.length > 1 ? "s" : ""} que también aparece
              {alertas.length > 1 ? "n" : ""} en otro equipo.
            </p>
          )}
          {marcadas > 0 && (
            <p className="font-semibold text-amber-700">
              Marcaste {marcadas} persona{marcadas > 1 ? "s" : ""} para corregir: si apruebas, esas notas se
              descartan.
            </p>
          )}
        </div>
      ),
      confirmar: "Sí, aprobar",
    });
    if (!ok) return;
    setAprobando(true);
    setAlerta(null);
    try {
      await inscripcionesApi.aprobar(inscripcion.id);
      setNotas({});
      await refrescar();
      setAlerta({ tone: "success", message: `${inscripcion.nombre_equipo} ya es un equipo del torneo.` });
    } catch (err) {
      setAlerta({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setAprobando(false);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      <div>
        <Link to="/admin/inscripciones" className="text-sm font-semibold text-navy/60 hover:text-gold-dark">
          ← Inscripciones
        </Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="heading truncate text-3xl text-navy">{inscripcion.nombre_equipo}</h1>
            <p className="text-sm text-navy/60">
              {categoriaLabel(inscripcion.categoria)} · {jugadores} jugadores
            </p>
          </div>
          <EstadoInscripcionBadge estado={inscripcion.estado} />
        </div>
      </div>

      <Alert alert={alerta} onDismiss={() => setAlerta(null)} />

      <Card className="grid gap-3 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase text-navy/40">Entrenador</p>
          <p className="font-semibold text-navy">{inscripcion.delegado_nombre ?? "—"}</p>
          {inscripcion.delegado_correo && <p className="text-navy/70">{inscripcion.delegado_correo}</p>}
          {inscripcion.delegado_telefono && <p className="text-navy/70">WhatsApp: {inscripcion.delegado_telefono}</p>}
          <button
            type="button"
            className="mt-1 text-sm font-semibold text-navy underline hover:text-gold-dark"
            onClick={async () => {
              // El entrenador olvidó su clave: antes solo el admin podía cambiarla.
              const clave = await pedirTexto({
                titulo: "Clave nueva para el entrenador",
                mensaje: `Escríbela y pásasela a ${inscripcion.delegado_nombre ?? "el entrenador"} por WhatsApp. La anterior deja de servir.`,
                label: "Clave nueva (mínimo 8 caracteres)",
                confirmar: "Guardar clave",
                requerido: true,
              });
              if (!clave) return;
              try {
                await inscripcionesApi.claveEntrenador(inscripcion.delegado_id, clave);
                setAlerta({ tone: "success", message: "Clave cambiada. Pásasela al entrenador por un medio privado." });
              } catch (err) {
                setAlerta({ tone: "error", message: getErrorMessage(err) });
              }
            }}
          >
            ¿Olvidó su clave? Ponerle una nueva
          </button>
        </div>
        <div className="text-navy/70">
          <p>Enviada: {fechaHora(inscripcion.enviada_at)}</p>
          {inscripcion.revisada_at && (
            <p>
              Última revisión: {fechaHora(inscripcion.revisada_at)}
              {inscripcion.revisada_por ? ` por ${inscripcion.revisada_por}` : ""}
            </p>
          )}
          {inscripcion.politica_aceptada_at && (
            <p>Autorizó el tratamiento de datos: {fechaHora(inscripcion.politica_aceptada_at)}</p>
          )}
        </div>
        {whatsapp && (inscripcion.estado === "OBSERVADA" || inscripcion.estado === "APROBADA") && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700 sm:col-span-2 sm:justify-self-start"
          >
            {inscripcion.estado === "APROBADA" ? "Avisarle por WhatsApp que quedó aprobada" : "Avisarle por WhatsApp que debe corregir"}
          </a>
        )}
      </Card>

      {inscripcion.estado === "APROBADA" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
          <p className="font-semibold">✓ Aprobada: el equipo ya está en el torneo.</p>
          <p className="mt-1">
            Cambios de nombre, grupo o jugadores se hacen desde{" "}
            <Link to="/admin/equipos" className="font-semibold underline">
              Equipos
            </Link>{" "}
            y{" "}
            <Link to="/admin/jugadores" className="font-semibold underline">
              Jugadores
            </Link>
            .
          </p>
        </div>
      )}

      {(inscripcion.estado === "BORRADOR" || inscripcion.estado === "OBSERVADA") && (
        <div className="rounded-xl border border-navy/10 bg-white p-4 text-sm text-navy/80">
          <p className="font-semibold text-navy">
            {inscripcion.estado === "BORRADOR"
              ? "El entrenador todavía no la ha enviado."
              : "Esperando a que el entrenador corrija y la reenvíe."}
          </p>
          {inscripcion.estado === "OBSERVADA" && inscripcion.observacion && (
            <p className="mt-1">Se le pidió: {inscripcion.observacion}</p>
          )}
          <p className="mt-2">Si no se las arregla, puedes llenarla o corregirla tú a su nombre.</p>
          <Link
            to={`/admin/inscripciones/${inscripcion.id}/llenar?paso=jugadores`}
            className="mt-3 inline-flex min-h-[40px] items-center rounded-xl border border-navy/20 px-3.5 font-semibold text-navy hover:bg-navy/5"
          >
            Llenar a nombre del entrenador
          </Link>
        </div>
      )}

      {inscripcion.faltantes.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Le falta:</p>
          <ul className="mt-1 list-disc pl-5">
            {inscripcion.faltantes.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {alertas.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">
            ⚠ {alertas.length} documento{alertas.length > 1 ? "s" : ""} también aparece
            {alertas.length > 1 ? "n" : ""} en otro equipo
          </p>
          <p className="mt-1">
            Puede ser un error de tipeo o un jugador inscrito dos veces. Revísalo antes de aprobar; si hay una
            explicación (por ejemplo, el mismo entrenador en dos categorías), puedes aprobar igual.
          </p>
        </div>
      )}

      {enRevision && (
        <p className="rounded-xl bg-navy/5 p-3 text-sm text-navy/80">
          Revisa a cada persona: que la cara y el documento se vean bien y que el nombre, el número y la fecha
          coincidan con el documento. Toca una foto para verla en grande. Si algo no cuadra, márcala para
          corregir; si es un error pequeño, corrígelo tú con «Editar».
        </p>
      )}

      {GRUPOS.map(([titulo, tipo]) => {
        const lista = personasDe(inscripcion.personas, tipo);
        if (lista.length === 0) return null;
        return (
          <section key={tipo}>
            <h2 className="heading mb-2 text-xl text-navy">
              {titulo} · {lista.length}
            </h2>
            <ul className="space-y-3">
              {lista.map((p) => (
                <PersonaRevision
                  key={p.id}
                  inscripcion={inscripcion}
                  persona={p}
                  alertas={alertas.filter((a) => a.persona_id === p.id)}
                  enRevision={enRevision}
                  nota={notas[p.id]}
                  onNota={(n) => ponerNota(p.id, n)}
                  onEditar={() => setModal({ modo: "editar", personaId: p.id })}
                />
              ))}
            </ul>
          </section>
        );
      })}

      {enRevision && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-navy/10 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setPidiendo(true)} disabled={aprobando}>
              Pedir corrección{marcadas > 0 ? ` (${marcadas})` : ""}
            </Button>
            <Button variant="success" loading={aprobando} onClick={aprobar}>
              Aprobar equipo
            </Button>
          </div>
        </div>
      )}

      {pidiendo && (
        <PedirCorreccion
          inscripcion={inscripcion}
          notas={notas}
          onCerrar={() => setPidiendo(false)}
          onHecho={async () => {
            setPidiendo(false);
            setNotas({});
            await refrescar();
            setAlerta({ tone: "success", message: "Listo: la inscripción volvió al entrenador para que la corrija." });
          }}
        />
      )}
      {modal && (
        <PersonaModal
          inscripcion={inscripcion}
          estado={modal}
          onEstado={setModal}
          onCambio={refrescar}
          organizador
        />
      )}
      {dialogo}
    </div>
  );
}

/** El asistente del entrenador, usado por el organizador a nombre de él. */
export function LlenarInscripcionPage() {
  const id = useParams().id;
  return <InscripcionEquipoPage organizador volverA={`/admin/inscripciones/${id}`} volverLabel="Revisión" />;
}
