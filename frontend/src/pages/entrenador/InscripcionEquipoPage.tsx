import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import {
  inscripcionesApi,
  type Inscripcion,
  type Persona,
  type TipoPersona,
} from "../../api/inscripcionesApi";
import { useAsync } from "../../hooks/useAsync";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { Select } from "../../components/ui/Select";
import { useDialogo } from "../../components/ui/useDialogo";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { useFotoUrl } from "../../components/inscripcion/FotoPersona";
import { NumerosCamiseta } from "../../components/inscripcion/NumerosCamiseta";
import { PersonaModal, type ModoPersona } from "../../components/inscripcion/PersonaModal";
import { AyudaWhatsApp } from "../../layouts/EntrenadorLayout";
import { categoriaLabel, categoriaOptions, type Categoria } from "../../lib/categories";
import { cn } from "../../lib/cn";
import { reglasActuales } from "../../lib/reglas";
import { useSitio } from "../../context/SitioContext";
import {
  ESTADO_INSCRIPCION,
  fotosFaltantes,
  formatoFecha,
  personasDe,
  TIPO_DOCUMENTO_LABEL,
} from "../../lib/inscripcion";

const PASOS = [
  { clave: "equipo", titulo: "Equipo" },
  { clave: "jugadores", titulo: "Jugadores" },
  { clave: "tecnico", titulo: "Cuerpo técnico" },
  { clave: "enviar", titulo: "Revisar y enviar" },
] as const;
type Paso = (typeof PASOS)[number]["clave"];

const completas = (personas: Persona[]) => personas.every((p) => fotosFaltantes(p) === 0);

function pasoListo(paso: Paso, i: Inscripcion): boolean {
  const jugadores = personasDe(i.personas, "JUGADOR");
  const tecnico = [...personasDe(i.personas, "ENTRENADOR"), ...personasDe(i.personas, "ASISTENTE")];
  if (paso === "equipo") return true;
  if (paso === "jugadores") return jugadores.length >= reglasActuales().min_jugadores && completas(jugadores);
  if (paso === "tecnico") return personasDe(i.personas, "ENTRENADOR").length > 0 && completas(tecnico);
  return i.faltantes.length === 0;
}

// --- Tarjeta de una persona ----------------------------------------------------

function FilaPersona({
  persona,
  editable,
  onEditar,
  onFotos,
  onQuitar,
}: {
  persona: Persona;
  editable: boolean;
  onEditar: () => void;
  onFotos: () => void;
  onQuitar: () => void;
}) {
  const faltan = fotosFaltantes(persona);
  return (
    <li className="rounded-xl border border-navy/10 bg-white p-3">
      <div className="flex items-start gap-3">
        {persona.numero_camiseta != null ? (
          <span className="heading flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-xl text-cream">
            {persona.numero_camiseta}
          </span>
        ) : (
          persona.tipo === "JUGADOR" && (
            // Sin número todavía (es opcional): el círculo se queda para que la lista no baile.
            <span className="heading flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy/10 text-sm text-navy/60">
              s/n
            </span>
          )
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-navy">{persona.nombre}</p>
          <p className="text-xs text-navy/60">
            {TIPO_DOCUMENTO_LABEL[persona.tipo_documento]} {persona.numero_documento} · {persona.edad} años
          </p>
          <p className={cn("mt-1 text-xs font-semibold", faltan ? "text-amber-700" : "text-emerald-700")}>
            {faltan === 0 ? "✓ Fotos completas" : `Falta${faltan > 1 ? "n" : ""} ${faltan} foto${faltan > 1 ? "s" : ""}`}
          </p>
          {persona.observacion && (
            <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
              <span className="font-semibold">Corregir: </span>
              {persona.observacion}
            </p>
          )}
        </div>
      </div>
      {editable && (
        <div className="mt-3 flex flex-wrap gap-2">
          {faltan > 0 && (
            <Button size="sm" onClick={onFotos}>
              Subir fotos
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onEditar}>
            Editar
          </Button>
          <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50" onClick={onQuitar}>
            Quitar
          </Button>
        </div>
      )}
    </li>
  );
}

function ListaPersonas({
  personas,
  editable,
  onModo,
  onQuitar,
}: {
  personas: Persona[];
  editable: boolean;
  onModo: (m: ModoPersona) => void;
  onQuitar: (p: Persona) => void;
}) {
  if (personas.length === 0) return null;
  return (
    <ul className="space-y-2">
      {personas.map((p) => (
        <FilaPersona
          key={p.id}
          persona={p}
          editable={editable}
          onEditar={() => onModo({ modo: "editar", personaId: p.id })}
          onFotos={() => onModo({ modo: "fotos", personaId: p.id })}
          onQuitar={() => onQuitar(p)}
        />
      ))}
    </ul>
  );
}

// --- Paso 1: equipo ------------------------------------------------------------

function PasoEquipo({
  inscripcion,
  onGuardado,
  onBorrada,
}: {
  inscripcion: Inscripcion;
  onGuardado: () => Promise<void>;
  onBorrada: () => void;
}) {
  const { confirmar, dialogo } = useDialogo();
  const [nombre, setNombre] = useState(inscripcion.nombre_equipo);
  const [categoria, setCategoria] = useState<Categoria>(inscripcion.categoria);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambio = nombre.trim() !== inscripcion.nombre_equipo || categoria !== inscripcion.categoria;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setAviso(null);
    setErrores({});
    setGuardando(true);
    try {
      await inscripcionesApi.update(inscripcion.id, { nombre_equipo: nombre.trim(), categoria });
      await onGuardado();
      setAviso({ ok: true, texto: "✓ Cambios guardados" });
    } catch (err) {
      setErrores(getErrorDetails(err));
      setAviso({ ok: false, texto: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    const ok = await confirmar({
      titulo: "¿Borrar esta inscripción?",
      mensaje: `Se borran ${inscripcion.nombre_equipo} y todos sus jugadores y fotos. No se puede deshacer.`,
      confirmar: "Sí, borrar",
      tono: "danger",
    });
    if (!ok) return;
    try {
      await inscripcionesApi.remove(inscripcion.id);
      onBorrada();
    } catch (err) {
      setAviso({ ok: false, texto: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={guardar} className="space-y-4">
        <Input
          label="Nombre del equipo"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errores.nombre_equipo}
        />
        <Select
          label="Categoría"
          options={categoriaOptions()}
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as Categoria)}
          error={errores.categoria}
        />
        {aviso && (
          <p className={cn("text-sm", aviso.ok ? "text-emerald-700" : "text-red-700")} role={aviso.ok ? "status" : "alert"}>
            {aviso.texto}
          </p>
        )}
        {cambio && (
          <Button type="submit" variant="secondary" loading={guardando}>
            Guardar cambios
          </Button>
        )}
      </form>
      {inscripcion.estado === "BORRADOR" && (
        <button
          type="button"
          onClick={borrar}
          className="text-sm font-semibold text-red-700 underline hover:text-red-800"
        >
          Borrar esta inscripción
        </button>
      )}
      {dialogo}
    </div>
  );
}

// --- Paso 4: revisar y enviar ------------------------------------------------

function PasoEnviar({
  inscripcion,
  organizador,
  onEnviada,
  onRefrescar,
  irA,
}: {
  inscripcion: Inscripcion;
  organizador: boolean;
  onEnviada: () => Promise<void>;
  onRefrescar: () => Promise<void>;
  irA: (paso: Paso) => void;
}) {
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const jugadores = personasDe(inscripcion.personas, "JUGADOR").length;
  const asistentes = personasDe(inscripcion.personas, "ASISTENTE").length;
  const entrenador = personasDe(inscripcion.personas, "ENTRENADOR")[0];

  const enviar = async () => {
    setError(null);
    setEnviando(true);
    try {
      await inscripcionesApi.enviar(inscripcion.id, acepta);
    } catch (err) {
      setError(getErrorMessage(err));
      setEnviando(false);
      // Puede que falte algo que no se veía: se refresca la lista de faltantes.
      await onRefrescar();
      return;
    }
    await onEnviada();
  };

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Jugadores", jugadores],
          ["Entrenador", entrenador ? 1 : 0],
          ["Asistentes", asistentes],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white p-3 shadow-card">
            <dt className="text-xs text-navy/60">{k}</dt>
            <dd className="heading text-3xl text-navy">{v}</dd>
          </div>
        ))}
      </dl>

      {inscripcion.faltantes.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">Para poder enviarla todavía falta:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
            {inscripcion.faltantes.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => irA("jugadores")}>
              Ir a jugadores
            </Button>
            <Button size="sm" variant="outline" onClick={() => irA("tecnico")}>
              Ir a cuerpo técnico
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="font-semibold text-emerald-900">✓ Está todo completo.</p>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-navy">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
              checked={acepta}
              onChange={(e) => setAcepta(e.target.checked)}
            />
            <span>
              {organizador
                ? `Confirmo que ${inscripcion.delegado_nombre ?? "el entrenador"}, como responsable del equipo, revisó los datos, tiene la autorización de cada jugador (y de los padres o acudientes de los menores de edad) y autoriza su tratamiento según la `
                : "Como responsable del equipo, confirmo que los datos son correctos, que tengo la autorización de cada jugador (y de los padres o acudientes de los menores de edad) y autorizo su tratamiento según la "}
              <Link to="/privacidad" target="_blank" className="font-semibold underline">
                política de privacidad
              </Link>
              .
            </span>
          </label>
          <Button size="lg" fullWidth disabled={!acepta} loading={enviando} onClick={enviar}>
            Enviar inscripción
          </Button>
          {!organizador && (
            <p className="text-xs text-navy/60">
              Después de enviarla ya no podrás cambiarla, salvo que la organización te pida corregir algo.
            </p>
          )}
        </div>
      )}
      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

// --- Vista de solo lectura (enviada o aprobada) ------------------------------

/** Miniatura chica de una foto guardada (vista de solo lectura). */
function FotoChica({ inscripcion, persona, tipo }: { inscripcion: Inscripcion; persona: Persona; tipo: "cara" | "documento" }) {
  const tiene = tipo === "cara" ? persona.tiene_foto_cara : persona.tiene_foto_documento;
  const { url } = useFotoUrlSiHay(inscripcion.id, persona, tipo, tiene);
  const titulo = tipo === "cara" ? "Foto de la cara" : "Foto del documento";
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-navy/10 bg-navy/5 text-[10px] text-navy/50">
      {url ? <img src={url} alt={`${titulo} de ${persona.nombre}`} className="h-full w-full object-cover" /> : tiene ? "…" : "Falta"}
    </span>
  );
}

function useFotoUrlSiHay(id: number, persona: Persona, tipo: "cara" | "documento", tiene: boolean) {
  // El hook siempre se llama (reglas de React); si no hay foto, se ignora el resultado.
  const r = useFotoUrl(id, persona, tipo);
  return tiene ? r : { url: null, fallo: false };
}

function VistaEnviada({ inscripcion }: { inscripcion: Inscripcion }) {
  const aprobada = inscripcion.estado === "APROBADA";
  // Ya aprobada, lo principal son los números: la lista queda plegada.
  const [abierta, setAbierta] = useState(!aprobada);
  const grupos: [string, TipoPersona][] = [
    ["Jugadores", "JUGADOR"],
    ["Entrenador", "ENTRENADOR"],
    ["Asistentes técnicos", "ASISTENTE"],
  ];
  const total = inscripcion.personas.length;
  if (!abierta) {
    return (
      <Button variant="outline" fullWidth onClick={() => setAbierta(true)}>
        Ver los {total} inscritos y sus fotos
      </Button>
    );
  }
  return (
    <div className="space-y-5">
      {grupos.map(([titulo, tipo]) => {
        const lista = personasDe(inscripcion.personas, tipo);
        if (lista.length === 0) return null;
        return (
          <section key={tipo}>
            <h2 className="heading mb-2 text-xl text-navy">
              {titulo} · {lista.length}
            </h2>
            <ul className="divide-y divide-navy/5 rounded-xl border border-navy/10 bg-white">
              {lista.map((p) => (
                <li key={p.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p translate="no" className="break-words font-semibold text-navy">
                      {/* Ya aprobada, el número vigente es el de «Números de camiseta» (puede haber cambiado). */}
                      {p.numero_camiseta != null && !aprobada && (
                        <span className="mr-2 text-gold-dark">#{p.numero_camiseta}</span>
                      )}
                      {p.nombre}
                    </p>
                    <p className="text-xs text-navy/60">
                      {TIPO_DOCUMENTO_LABEL[p.tipo_documento]} {p.numero_documento} · {formatoFecha(p.fecha_nacimiento)}
                    </p>
                  </div>
                  <FotoChica inscripcion={inscripcion} persona={p} tipo="cara" />
                  <FotoChica inscripcion={inscripcion} persona={p} tipo="documento" />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// --- Página -----------------------------------------------------------------------

/**
 * El asistente de 4 pasos. Lo usa el entrenador y también el organizador
 * cuando llena la inscripción a nombre de un entrenador (plan B): cambian
 * los textos y a dónde se vuelve.
 */
export function InscripcionEquipoPage({
  organizador = false,
  volverA = "/entrenador",
  volverLabel = "Mis equipos",
}: {
  organizador?: boolean;
  volverA?: string;
  volverLabel?: string;
} = {}) {
  const id = Number(useParams().id);
  const { reglas } = useSitio();
  const { min_jugadores: MIN_JUGADORES, max_jugadores: MAX_JUGADORES, max_asistentes: MAX_ASISTENTES } = reglas;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [modal, setModal] = useState<ModoPersona | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirmar, dialogo } = useDialogo();
  const { data: inscripcion, loading, error: errorCarga, reload, refrescar } = useAsync(
    () => inscripcionesApi.get(id),
    [id],
  );

  const pedido = params.get("paso");
  const paso: Paso = PASOS.some((p) => p.clave === pedido) ? (pedido as Paso) : "equipo";
  const indice = PASOS.findIndex((p) => p.clave === paso);
  const irA = (p: Paso) => {
    setError(null);
    setParams({ paso: p });
  };

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [paso]);

  if (loading) return <LoadingState label="Cargando la inscripción…" />;
  if (errorCarga || !inscripcion) {
    return <ErrorState message={errorCarga ?? undefined} onRetry={reload} volverA={volverA} volverLabel={`Volver a ${volverLabel.toLowerCase()}`} />;
  }

  const editable = inscripcion.editable;
  const jugadores = personasDe(inscripcion.personas, "JUGADOR");
  const entrenador = personasDe(inscripcion.personas, "ENTRENADOR");
  const asistentes = personasDe(inscripcion.personas, "ASISTENTE");

  const quitar = async (p: Persona) => {
    const ok = await confirmar({
      titulo: `¿Quitar a ${p.nombre}?`,
      mensaje: "Se borran sus datos y sus fotos de esta inscripción.",
      confirmar: "Sí, quitar",
      tono: "danger",
    });
    if (!ok) return;
    setError(null);
    try {
      await inscripcionesApi.eliminarPersona(inscripcion.id, p.id);
      await refrescar();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const cabecera = (
    <div>
      <Link to={volverA} className="text-sm font-semibold text-navy/60 hover:text-gold-dark">
        ← {volverLabel}
      </Link>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="heading truncate text-3xl text-navy">{inscripcion.nombre_equipo}</h1>
          <p className="text-sm text-navy/60">{categoriaLabel(inscripcion.categoria)}</p>
        </div>
        <EstadoInscripcionBadge estado={inscripcion.estado} />
      </div>
      {inscripcion.estado === "OBSERVADA" && (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900" role="status">
          <p className="font-semibold">{organizador ? "Se le pidió corregir:" : "La organización te pidió corregir algo:"}</p>
          <p className="mt-1 text-sm">{inscripcion.observacion || "Revisa los datos marcados."}</p>
          <p className="mt-2 text-xs">Cuando lo corrijas, ve a «Revisar y enviar» y envíala de nuevo.</p>
        </div>
      )}
    </div>
  );

  if (!editable) {
    return (
      <div className="space-y-5">
        {cabecera}
        {params.get("enviada") && inscripcion.estado === "ENVIADA" && (
          <div className="rounded-xl bg-emerald-600 p-4 text-center text-white" role="status">
            <p className="heading text-2xl">¡Inscripción enviada!</p>
            <p className="text-sm text-white/90">
              La organización la va a revisar. Si hay que corregir algo, lo verás aquí en «Mis equipos».
            </p>
          </div>
        )}
        <Card className="p-4 text-sm text-navy/80">
          <p>{ESTADO_INSCRIPCION[inscripcion.estado].descripcion}</p>
          {inscripcion.estado === "ENVIADA" && (
            <p className="mt-2 text-navy/60">
              ¿Te equivocaste en algo? Escríbele a la organización para que te habilite la corrección.
            </p>
          )}
          {!organizador && (
            <AyudaWhatsApp
              className="mt-3"
              mensaje={`Hola, tengo una consulta sobre la inscripción de ${inscripcion.nombre_equipo} (${categoriaLabel(inscripcion.categoria)}).`}
            />
          )}
        </Card>
        {inscripcion.estado === "APROBADA" && <NumerosCamiseta inscripcionId={inscripcion.id} />}
        <VistaEnviada inscripcion={inscripcion} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {cabecera}

      {/* Pasos: se puede saltar a cualquiera; el ✓ dice cuáles están completos. */}
      <nav aria-label="Pasos de la inscripción">
        <ol className="grid grid-cols-4 gap-1">
          {PASOS.map((p, i) => {
            const actual = p.clave === paso;
            const listo = pasoListo(p.clave, inscripcion);
            return (
              <li key={p.clave}>
                <button
                  type="button"
                  onClick={() => irA(p.clave)}
                  aria-current={actual ? "step" : undefined}
                  className={cn(
                    "flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] font-semibold leading-tight transition-colors sm:text-xs",
                    actual ? "bg-navy text-cream" : "text-navy/70 hover:bg-navy/5",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full text-sm",
                      listo && p.clave !== "enviar" ? "bg-emerald-600 text-white" : actual ? "bg-gold text-navy" : "bg-navy/10",
                    )}
                    aria-hidden="true"
                  >
                    {listo && p.clave !== "enviar" ? "✓" : i + 1}
                  </span>
                  {p.titulo}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <Card className="p-4 sm:p-5">
        <h2 className="heading mb-1 text-2xl text-navy">
          Paso {indice + 1}: {PASOS[indice].titulo}
        </h2>

        {paso === "equipo" && (
          <>
            <p className="mb-4 text-sm text-navy/70">Revisa el nombre y la categoría del equipo.</p>
            <PasoEquipo
              inscripcion={inscripcion}
              onGuardado={refrescar}
              onBorrada={() => navigate(organizador ? "/admin/inscripciones" : volverA, { replace: true })}
            />
          </>
        )}

        {paso === "jugadores" && (
          <div className="space-y-4">
            <p className="text-sm text-navy/70">
              Agrega a cada jugador con sus datos y sus dos fotos. Mínimo {MIN_JUGADORES}, máximo{" "}
              {MAX_JUGADORES}. Llevas <strong className="text-navy">{jugadores.length}</strong>.
            </p>
            <ListaPersonas personas={jugadores} editable onModo={setModal} onQuitar={quitar} />
            {jugadores.length < MAX_JUGADORES ? (
              <Button size="lg" fullWidth onClick={() => setModal({ modo: "nueva", tipo: "JUGADOR" })}>
                + Agregar jugador
              </Button>
            ) : (
              <p className="text-center text-sm text-navy/60">Ya tienes los {MAX_JUGADORES} jugadores permitidos.</p>
            )}
          </div>
        )}

        {paso === "tecnico" && (
          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="font-semibold text-navy">{organizador ? "Entrenador" : "Entrenador (tú)"}</h3>
              {entrenador.length === 0 ? (
                <>
                  <p className="text-sm text-navy/70">
                    {organizador
                      ? "El entrenador también necesita registrar sus datos y sus fotos."
                      : "Tú también necesitas registrar tus datos y tus fotos."}
                  </p>
                  <Button fullWidth onClick={() => setModal({ modo: "nueva", tipo: "ENTRENADOR" })}>
                    {organizador ? "+ Agregar datos del entrenador" : "+ Agregar mis datos"}
                  </Button>
                </>
              ) : (
                <ListaPersonas personas={entrenador} editable onModo={setModal} onQuitar={quitar} />
              )}
            </section>
            <section className="space-y-2">
              <h3 className="font-semibold text-navy">
                Asistentes técnicos <span className="font-normal text-navy/60">(opcional, máximo {MAX_ASISTENTES})</span>
              </h3>
              <ListaPersonas personas={asistentes} editable onModo={setModal} onQuitar={quitar} />
              {asistentes.length < MAX_ASISTENTES && (
                <Button variant="outline" fullWidth onClick={() => setModal({ modo: "nueva", tipo: "ASISTENTE" })}>
                  + Agregar asistente
                </Button>
              )}
            </section>
          </div>
        )}

        {paso === "enviar" && (
          <PasoEnviar
            inscripcion={inscripcion}
            organizador={organizador}
            onEnviada={async () => {
              setParams({ enviada: "1" });
              await refrescar();
            }}
            onRefrescar={refrescar}
            irA={irA}
          />
        )}

        {error && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
      </Card>

      <div className="flex gap-2">
        {indice > 0 && (
          <Button variant="ghost" size="lg" onClick={() => irA(PASOS[indice - 1].clave)}>
            ← Atrás
          </Button>
        )}
        {indice < PASOS.length - 1 && (
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => irA(PASOS[indice + 1].clave)}>
            {/* En el celular el nombre del paso no cabe: solo lo leen los lectores de pantalla. */}
            Siguiente<span className="sr-only sm:not-sr-only">: {PASOS[indice + 1].titulo}</span> →
          </Button>
        )}
      </div>

      {modal && (
        <PersonaModal
          inscripcion={inscripcion}
          estado={modal}
          onEstado={setModal}
          onCambio={refrescar}
          organizador={organizador}
        />
      )}
      {dialogo}
    </div>
  );
}
