import { useEffect, useState } from "react";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import { sitioApi, type DatosSitio } from "../../api/sitioApi";
import { useSitio } from "../../context/SitioContext";
import { useAsync } from "../../hooks/useAsync";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { CONTACTO, SOCIALS } from "../../lib/social";

/**
 * Datos del torneo que antes estaban en el código o en variables del servidor:
 * contacto, redes y responsable de los datos (política de privacidad). Lo que
 * se guarda aquí se ve en la página al instante, sin redesplegar. Vacío = el
 * valor de siempre.
 */

type Campo = keyof DatosSitio;

const SECCIONES: { titulo: string; nota?: string; campos: [Campo, string, string?][] }[] = [
  {
    titulo: "Contacto",
    nota: "El WhatsApp es el del botón «Ayuda» que ven los entrenadores.",
    campos: [
      ["whatsapp", "WhatsApp de ayuda", "Con + y el indicativo: +57 300 123 4567"],
      ["email", "Correo de la organización"],
      ["ubicacion", "Ciudad o lugar"],
    ],
  },
  {
    titulo: "Redes sociales",
    nota: "Pega el enlace completo de cada una. Las vacías no se muestran.",
    campos: [
      ["instagram", "Instagram"],
      ["facebook", "Facebook"],
      ["youtube", "YouTube"],
      ["tiktok", "TikTok"],
      ["twitter", "X (Twitter)"],
    ],
  },
  {
    titulo: "Política de privacidad",
    nota: "Quién responde por los datos de los inscritos (Ley 1581). Aparece en la página de privacidad.",
    campos: [
      ["responsable_nombre", "Nombre legal del responsable", "Ej.: Corporación Deportiva …"],
      ["responsable_nit", "NIT"],
      ["responsable_domicilio", "Domicilio"],
      ["plazo_borrado", "Cuánto se guardan las fotos y documentos (frase completa)", "Ej.: Las fotos y documentos se borran 3 meses después del torneo."],
    ],
  },
];

/** Lo que se usa hoy si el campo queda vacío, para mostrarlo de ejemplo. */
function valorDeSiempre(campo: Campo): string {
  if (campo === "email") return CONTACTO.email;
  if (campo === "whatsapp") return CONTACTO.whatsapp;
  if (campo === "ubicacion") return CONTACTO.ubicacion;
  return SOCIALS.find((s) => s.key === campo)?.url ?? "";
}

export function DatosTorneoPage() {
  const { recargar } = useSitio();
  const { data, loading, error, reload } = useAsync(() => sitioApi.get(), []);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<AlertState | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (data) setValores(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? ""])));
  }, [data]);

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const cambiados = (Object.keys(data) as Campo[]).filter((k) => (valores[k] ?? "") !== (data[k] ?? ""));

  const guardar = async () => {
    setErrores({});
    setAviso(null);
    setGuardando(true);
    try {
      await sitioApi.guardar(Object.fromEntries(cambiados.map((k) => [k, valores[k].trim() || null])));
      await Promise.all([reload(), recargar()]);
      setAviso({ tone: "success", message: "Guardado. Ya se ve en la página." });
    } catch (err) {
      setErrores(getErrorDetails(err));
      setAviso({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="heading text-4xl text-navy">Datos del torneo</h1>
        <p className="mt-1 text-sm text-navy/70">
          Se ven en la página al instante. Si dejas un campo vacío, se usa el valor de siempre.
        </p>
      </div>
      <Alert alert={aviso} onDismiss={() => setAviso(null)} />
      {SECCIONES.map((sec) => (
        <Card key={sec.titulo} className="space-y-3 p-5">
          <div>
            <h2 className="heading text-2xl text-navy">{sec.titulo}</h2>
            {sec.nota && <p className="text-xs text-navy/60">{sec.nota}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {sec.campos.map(([campo, label, ejemplo]) => (
              <Input
                key={campo}
                label={label}
                value={valores[campo] ?? ""}
                onChange={(e) => setValores((v) => ({ ...v, [campo]: e.target.value }))}
                placeholder={valorDeSiempre(campo) || ejemplo}
                error={errores[campo]}
              />
            ))}
          </div>
        </Card>
      ))}
      <div className="sticky bottom-3 flex justify-end">
        <Button size="lg" loading={guardando} disabled={cambiados.length === 0} onClick={guardar}>
          {cambiados.length === 0 ? "Sin cambios" : `Guardar cambios (${cambiados.length})`}
        </Button>
      </div>
    </div>
  );
}
