import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import {
  inscripcionesApi,
  type ConfigInscripcion,
  type CuentaEntrenador,
  type ReglasInscripcion,
} from "../../api/inscripcionesApi";
import { useSitio } from "../../context/SitioContext";
import { REGLAS_POR_DEFECTO } from "../../lib/reglas";
import { useAsync } from "../../hooks/useAsync";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { FilterPills } from "../../components/ui/FilterPills";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { categoriaLabel, categoriaOptions, type Categoria } from "../../lib/categories";
import { ESTADO_INSCRIPCION, errorNombre, errorTelefono, limpiarNombre } from "../../lib/inscripcion";
import { PasswordInput } from "../../components/ui/PasswordInput";
import type { EstadoInscripcion } from "../../api/inscripcionesApi";

/** Mensaje listo para mandar a los entrenadores por WhatsApp. */
export function mensajeInvitacion(enlace: string, codigo: string, guia?: string): string {
  return (
    "¡Hola! Ya están abiertas las inscripciones del Medellín Handball Cup.\n" +
    `1. Entra a ${enlace}\n` +
    `2. Crea tu cuenta con el código del torneo: ${codigo}\n` +
    "3. Agrega a tus jugadores con sus fotos y envía la inscripción." +
    (guia ? `\n\nGuía paso a paso: ${guia}` : "")
  );
}

const CAMPOS_REGLAS: [keyof ReglasInscripcion, string, string][] = [
  ["min_jugadores", "Mínimo de jugadores", "Para poder enviar la inscripción."],
  ["max_jugadores", "Máximo de jugadores", "Por equipo."],
  ["max_asistentes", "Máximo de asistentes", "Además del entrenador."],
  ["max_inscripciones", "Equipos por cuenta", "Cuántos equipos puede inscribir un entrenador."],
];

/** Reglas de la inscripción: antes eran fijas en el código. */
function Reglas({ config, onGuardada }: { config: ConfigInscripcion; onGuardada: (c: ConfigInscripcion) => void }) {
  const { recargar } = useSitio();
  const inicial = () =>
    Object.fromEntries(CAMPOS_REGLAS.map(([k]) => [k, String(config[k] ?? REGLAS_POR_DEFECTO[k])])) as Record<
      keyof ReglasInscripcion,
      string
    >;
  const [valores, setValores] = useState(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<AlertState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiado = CAMPOS_REGLAS.some(([k]) => valores[k] !== String(config[k] ?? REGLAS_POR_DEFECTO[k]));

  const guardar = async () => {
    setErrores({});
    setAviso(null);
    setGuardando(true);
    try {
      const cambios = Object.fromEntries(CAMPOS_REGLAS.map(([k]) => [k, Number(valores[k])])) as unknown as ReglasInscripcion;
      onGuardada(await inscripcionesApi.guardarConfig(cambios));
      await recargar(); // la guía, el formulario y los topes usan las nuevas de una vez
      setAviso({ tone: "success", message: "Reglas guardadas. Ya aplican para todos." });
    } catch (err) {
      setErrores(getErrorDetails(err));
      setAviso({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-navy/10 pt-4">
      <div>
        <p className="font-semibold text-navy">Reglas de la inscripción</p>
        <p className="text-xs text-navy/60">
          Si las cambias con inscripciones ya enviadas, esas no se tocan: las reglas nuevas aplican a lo
          que se agregue o se envíe desde ahora.
        </p>
      </div>
      <Alert alert={aviso} onDismiss={() => setAviso(null)} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CAMPOS_REGLAS.map(([k, label, ayuda]) => (
          <Input
            key={k}
            label={label}
            type="number"
            inputMode="numeric"
            min={0}
            value={valores[k]}
            onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value }))}
            error={errores[k]}
            ayuda={ayuda}
          />
        ))}
      </div>
      {cambiado && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={guardando} onClick={guardar}>
            Guardar reglas
          </Button>
          <Button variant="ghost" onClick={() => setValores(inicial())} disabled={guardando}>
            Deshacer
          </Button>
        </div>
      )}
    </div>
  );
}

function Configuracion({ config, onGuardada }: { config: ConfigInscripcion; onGuardada: (c: ConfigInscripcion) => void }) {
  const [codigo, setCodigo] = useState(config.codigo ?? "");
  const [errorCodigo, setErrorCodigo] = useState<string | undefined>();
  const [alerta, setAlerta] = useState<AlertState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => setCodigo(config.codigo ?? ""), [config.codigo]);

  const enlace = `${window.location.origin}/inscripcion`;
  const guia = `${window.location.origin}/guia-entrenador`;
  const mensaje = config.codigo ? mensajeInvitacion(enlace, config.codigo, guia) : "";

  const guardar = async (cambios: Partial<Pick<ConfigInscripcion, "abiertas" | "codigo">>, ok: string) => {
    setErrorCodigo(undefined);
    setGuardando(true);
    try {
      onGuardada(await inscripcionesApi.guardarConfig(cambios));
      setAlerta({ tone: "success", message: ok });
    } catch (err) {
      setErrorCodigo(getErrorDetails(err).codigo);
      setAlerta({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  const alternar = () => {
    const abrir = !config.abiertas;
    // Al abrir se guarda también el código escrito, para no exigir dos clics.
    const cambios = abrir ? { abiertas: true, codigo: codigo.trim() || null } : { abiertas: false };
    void guardar(cambios, abrir ? "Inscripciones abiertas." : "Inscripciones cerradas.");
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setAlerta({ tone: "error", message: "No se pudo copiar. Selecciona el texto y cópialo a mano." });
    }
  };

  return (
    <Card className="space-y-4 p-5">
      <Alert alert={alerta} onDismiss={() => setAlerta(null)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="heading flex items-center gap-2 text-2xl text-navy">
            <span
              aria-hidden="true"
              className={`inline-block h-3 w-3 rounded-full ${config.abiertas ? "bg-emerald-500" : "bg-red-500"}`}
            />
            {config.abiertas ? "Inscripciones abiertas" : "Inscripciones cerradas"}
          </p>
          <p className="text-sm text-navy/60">
            {config.abiertas
              ? "Los entrenadores pueden crear su cuenta e inscribir equipos."
              : "Nadie puede crear cuentas ni equipos nuevos. Las inscripciones devueltas para corregir sí se pueden reenviar."}
          </p>
        </div>
        <Button variant={config.abiertas ? "danger" : "success"} loading={guardando} onClick={alternar}>
          {config.abiertas ? "Cerrar inscripciones" : "Abrir inscripciones"}
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input
            label="Código del torneo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ej.: MHC2026"
            error={errorCodigo}
          />
        </div>
        <Button
          variant="outline"
          disabled={guardando || codigo.trim() === (config.codigo ?? "")}
          onClick={() => guardar({ codigo: codigo.trim() || null }, "Código guardado.")}
        >
          Guardar código
        </Button>
      </div>
      <p className="text-xs text-navy/60">
        Solo quien tenga el código puede crear una cuenta de entrenador. Si se filtra, cámbialo: las
        cuentas ya creadas siguen funcionando.
      </p>
      <Reglas config={config} onGuardada={onGuardada} />

      {config.abiertas && mensaje && (
        <div className="rounded-xl bg-navy/5 p-4">
          <p className="text-sm font-semibold text-navy">Mensaje para los entrenadores</p>
          <pre className="mt-2 whitespace-pre-wrap font-body text-sm text-navy/80">{mensaje}</pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={copiar}>
              {copiado ? "✓ Copiado" : "Copiar mensaje"}
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Compartir por WhatsApp
            </a>
          </div>
        </div>
      )}
    </Card>
  );
}

const CUENTA_VACIA = { nombre: "", correo: "", telefono: "", password: "" };

/** Plan B: crear la cuenta del entrenador que no pudo hacerlo solo. */
function CuentaEntrenadorNueva({ onCreada, onCancelar }: { onCreada: (c: CuentaEntrenador) => void; onCancelar: () => void }) {
  const [datos, setDatos] = useState(CUENTA_VACIA);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const campo = (k: keyof typeof CUENTA_VACIA) => ({
    value: datos[k],
    onChange: (e: { target: { value: string } }) => setDatos((d) => ({ ...d, [k]: e.target.value })),
    error: errores[k],
  });

  const crear = async () => {
    setError(null);
    const faltan: Record<string, string> = {};
    const errN = errorNombre(datos.nombre);
    if (errN) faltan.nombre = errN;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.correo.trim())) faltan.correo = "Escribe un correo válido.";
    const errT = errorTelefono(datos.telefono);
    if (errT) faltan.telefono = errT;
    if (datos.password.length < 8) faltan.password = "Mínimo 8 caracteres.";
    setErrores(faltan);
    if (Object.keys(faltan).length) return;
    setGuardando(true);
    try {
      onCreada(
        await inscripcionesApi.crearEntrenador({
          nombre: datos.nombre.normalize("NFC").trim().split(/\s+/).join(" "),
          correo: datos.correo.trim(),
          telefono: datos.telefono.trim(),
          password: datos.password,
        }),
      );
    } catch (err) {
      setErrores(getErrorDetails(err));
      setError(getErrorMessage(err));
      setGuardando(false);
    }
  };

  // No es un <form> propio: vive dentro del formulario de la inscripción.
  return (
    <div className="space-y-3 rounded-xl border border-navy/10 bg-cream p-3">
      <p className="text-sm font-semibold text-navy">Cuenta nueva de entrenador</p>
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <Input
        label="Nombre completo"
        maxLength={100}
        {...campo("nombre")}
        onChange={(e) => setDatos((d) => ({ ...d, nombre: limpiarNombre(e.target.value) }))}
      />
      <Input label="Correo (con él va a entrar)" type="email" autoCapitalize="none" {...campo("correo")} />
      <Input
        label="WhatsApp"
        type="tel"
        placeholder="Ej.: +57 300 123 4567"
        ayuda="Con + y el indicativo del país: +57 si es de Colombia."
        maxLength={30}
        {...campo("telefono")}
      />
      <PasswordInput
        label="Contraseña temporal"
        autoComplete="new-password"
        ayuda="Mínimo 8 caracteres. Pásasela al entrenador por un medio privado."
        {...campo("password")}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
        <Button variant="secondary" onClick={crear} loading={guardando}>
          Crear cuenta
        </Button>
      </div>
    </div>
  );
}

/** Plan B: el organizador abre la inscripción a nombre de un entrenador. */
function NuevaPorEntrenador({ onCerrar }: { onCerrar: () => void }) {
  const navigate = useNavigate();
  const { data: cuentas, loading, error } = useAsync(() => inscripcionesApi.entrenadores(), []);
  const [delegado, setDelegado] = useState("");
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [cuentaNueva, setCuentaNueva] = useState(false);
  const [creadas, setCreadas] = useState<CuentaEntrenador[]>([]);
  const [recienCreada, setRecienCreada] = useState<CuentaEntrenador | null>(null);

  const activas = [...(cuentas ?? []), ...creadas].filter((c: CuentaEntrenador) => c.activo);
  const opciones = activas.map((c) => ({ value: String(c.id), label: `${c.nombre} · ${c.correo}` }));

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErrorGeneral(null);
    const faltan: Record<string, string> = {};
    if (!delegado) faltan.delegado_id = "Elige el entrenador.";
    if (nombre.trim().length < 2) faltan.nombre_equipo = "Escribe el nombre del equipo.";
    if (!categoria) faltan.categoria = "Elige la categoría.";
    setErrores(faltan);
    if (Object.keys(faltan).length) return;
    setCreando(true);
    try {
      const nueva = await inscripcionesApi.create({
        nombre_equipo: nombre.trim(),
        categoria: categoria as Categoria,
        delegado_id: Number(delegado),
      });
      navigate(`/admin/inscripciones/${nueva.id}/llenar?paso=jugadores`);
    } catch (err) {
      setErrores(getErrorDetails(err));
      setErrorGeneral(getErrorMessage(err));
      setCreando(false);
    }
  };

  return (
    <Modal open title="Inscribir a nombre de un entrenador" onClose={onCerrar}>
      {loading ? (
        <LoadingState />
      ) : error ? (
        <p className="text-sm text-red-700" role="alert">{error}</p>
      ) : (
        <form onSubmit={crear} className="space-y-4" noValidate>
          <p className="text-sm text-navy/70">
            Para el entrenador que no se las arregla con el celular: tú llenas la inscripción y él la ve en
            su cuenta. Funciona aunque las inscripciones estén cerradas.
          </p>
          {errorGeneral && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {errorGeneral}
            </p>
          )}
          <Select
            label="Entrenador"
            options={opciones}
            placeholder={opciones.length ? "Elige…" : "Todavía no hay cuentas de entrenador"}
            value={delegado}
            onChange={(e) => setDelegado(e.target.value)}
            error={errores.delegado_id}
          />
          {recienCreada && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
              Cuenta creada. Pásale a {recienCreada.nombre} su correo ({recienCreada.correo}) y la contraseña por
              un medio privado.
            </p>
          )}
          {cuentaNueva ? (
            <CuentaEntrenadorNueva
              onCancelar={() => setCuentaNueva(false)}
              onCreada={(c) => {
                setCreadas((l) => [...l, c]);
                setDelegado(String(c.id));
                setRecienCreada(c);
                setCuentaNueva(false);
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setCuentaNueva(true)}
              className="text-sm font-semibold text-navy underline hover:text-gold-dark"
            >
              ¿No aparece? Créale la cuenta aquí
            </button>
          )}
          <Input
            label="Nombre del equipo"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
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
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onCerrar} disabled={creando}>
              Cancelar
            </Button>
            <Button type="submit" loading={creando} disabled={opciones.length === 0 || cuentaNueva}>
              Crear y llenar
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const ORDEN: EstadoInscripcion[] = ["ENVIADA", "OBSERVADA", "BORRADOR", "APROBADA"];

export function InscripcionesAdminPage() {
  const { data, loading, error, reload } = useAsync(async () => {
    const [config, inscripciones] = await Promise.all([inscripcionesApi.config(), inscripcionesApi.list()]);
    return { config, inscripciones };
  }, []);
  const [config, setConfig] = useState<ConfigInscripcion | null>(null);
  // El panel de inicio enlaza con ?estado=ENVIADA para abrir ya filtrado.
  const [params] = useSearchParams();
  const pedido = params.get("estado") as EstadoInscripcion | null;
  const [filtro, setFiltro] = useState<EstadoInscripcion | "">(pedido && ORDEN.includes(pedido) ? pedido : "");
  const [nueva, setNueva] = useState(false);
  useEffect(() => {
    if (data) setConfig(data.config);
  }, [data]);

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const inscripciones = [...data.inscripciones].sort(
    (a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado),
  );
  const conteo = Object.fromEntries(
    ORDEN.map((e) => [e, inscripciones.filter((i) => i.estado === e).length]),
  ) as Record<EstadoInscripcion, number>;
  const visibles = filtro ? inscripciones.filter((i) => i.estado === filtro) : inscripciones;
  const opcionesFiltro = [
    { value: "" as const, label: `Todas (${inscripciones.length})` },
    ...ORDEN.map((e) => ({ value: e, label: `${ESTADO_INSCRIPCION[e].label} (${conteo[e]})` })),
  ];

  return (
    <div className="space-y-6">
      <SectionTitle>Inscripciones</SectionTitle>
      {config && <Configuracion config={config} onGuardada={setConfig} />}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="heading text-2xl text-navy">Equipos inscritos</h2>
          <Button size="sm" variant="outline" onClick={() => setNueva(true)}>
            + Inscribir a nombre de un entrenador
          </Button>
        </div>
        {conteo.ENVIADA > 0 && (
          <p className="rounded-xl bg-gold/15 px-4 py-2 text-sm font-semibold text-navy">
            Tienes {conteo.ENVIADA} inscripción{conteo.ENVIADA > 1 ? "es" : ""} esperando revisión.
          </p>
        )}
        <FilterPills options={opcionesFiltro} value={filtro} onChange={setFiltro} />
        {visibles.length === 0 ? (
          <EmptyState
            title={inscripciones.length === 0 ? "Todavía no hay equipos inscritos" : "No hay inscripciones en este estado"}
            message={inscripciones.length === 0 ? "Aparecerán aquí a medida que los entrenadores los creen." : undefined}
          />
        ) : (
          <ul className="divide-y divide-navy/10 overflow-hidden rounded-xl bg-white shadow-card">
            {visibles.map((i) => (
              <li key={i.id}>
                <Link
                  to={`/admin/inscripciones/${i.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-navy/5 focus:outline-none focus-visible:bg-navy/5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">
                      {i.nombre_equipo}
                      {(i.alertas ?? 0) > 0 && (
                        <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-800">
                          ⚠ {i.alertas} documento{(i.alertas ?? 0) > 1 ? "s" : ""} repetido{(i.alertas ?? 0) > 1 ? "s" : ""}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-navy/60">
                      {categoriaLabel(i.categoria)} · {i.total_jugadores} jugadores · Entrenador: {i.delegado_nombre ?? "—"}
                    </p>
                  </div>
                  <span className="flex items-center gap-2">
                    <EstadoInscripcionBadge estado={i.estado} />
                    <span aria-hidden="true" className="text-navy/40">›</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {nueva && <NuevaPorEntrenador onCerrar={() => setNueva(false)} />}
    </div>
  );
}
