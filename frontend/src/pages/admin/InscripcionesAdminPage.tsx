import { useEffect, useState } from "react";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import { inscripcionesApi, type ConfigInscripcion } from "../../api/inscripcionesApi";
import { useAsync } from "../../hooks/useAsync";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { categoriaLabel } from "../../lib/categories";
import { ESTADO_INSCRIPCION } from "../../lib/inscripcion";
import type { EstadoInscripcion } from "../../api/inscripcionesApi";

/** Mensaje listo para mandar a los entrenadores por WhatsApp. */
export function mensajeInvitacion(enlace: string, codigo: string): string {
  return (
    "¡Hola! Ya están abiertas las inscripciones del Medellín Handball Cup.\n" +
    `1. Entra a ${enlace}\n` +
    `2. Crea tu cuenta con el código del torneo: ${codigo}\n` +
    "3. Agrega a tus jugadores con sus fotos y envía la inscripción."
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
  const mensaje = config.codigo ? mensajeInvitacion(enlace, config.codigo) : "";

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
          <p className="heading text-2xl text-navy">
            {config.abiertas ? "🟢 Inscripciones abiertas" : "🔴 Inscripciones cerradas"}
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

const ORDEN: EstadoInscripcion[] = ["ENVIADA", "OBSERVADA", "BORRADOR", "APROBADA"];

export function InscripcionesAdminPage() {
  const { data, loading, error, reload } = useAsync(async () => {
    const [config, inscripciones] = await Promise.all([inscripcionesApi.config(), inscripcionesApi.list()]);
    return { config, inscripciones };
  }, []);
  const [config, setConfig] = useState<ConfigInscripcion | null>(null);
  useEffect(() => {
    if (data) setConfig(data.config);
  }, [data]);

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const inscripciones = [...data.inscripciones].sort(
    (a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado),
  );
  const conteo = ORDEN.map((e) => [e, inscripciones.filter((i) => i.estado === e).length] as const);

  return (
    <div className="space-y-6">
      <SectionTitle>Inscripciones</SectionTitle>
      {config && <Configuracion config={config} onGuardada={setConfig} />}

      <section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {conteo.map(([estado, n]) => (
            <span key={estado} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy shadow-card">
              {ESTADO_INSCRIPCION[estado].label}: {n}
            </span>
          ))}
        </div>
        {inscripciones.length === 0 ? (
          <EmptyState title="Todavía no hay equipos inscritos" message="Aparecerán aquí a medida que los entrenadores los creen." />
        ) : (
          <ul className="divide-y divide-navy/10 overflow-hidden rounded-xl bg-white shadow-card">
            {inscripciones.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy">{i.nombre_equipo}</p>
                  <p className="text-xs text-navy/60">
                    {categoriaLabel(i.categoria)} · {i.total_jugadores} jugadores · Entrenador: {i.delegado_nombre ?? "—"}
                  </p>
                </div>
                <EstadoInscripcionBadge estado={i.estado} />
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-navy/50">La revisión y aprobación de cada inscripción llega en la próxima entrega.</p>
      </section>
    </div>
  );
}
