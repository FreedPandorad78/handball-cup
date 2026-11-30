import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { getErrorMessage } from "../../api/client";
import { inscripcionesApi, type Persona, type TipoFoto } from "../../api/inscripcionesApi";
import { tieneFoto } from "../../lib/inscripcion";
import { FotoInvalida, prepararFoto } from "../../lib/comprimirFoto";
import { revisarFoto } from "../../lib/revisarFoto";
import { cn } from "../../lib/cn";

const TEXTOS: Record<TipoFoto, { titulo: string; consejo: string }> = {
  cara: {
    titulo: "Foto de la cara",
    consejo: "De frente y con buena luz, sin gafas oscuras ni gorra. Como para un carné.",
  },
  documento: {
    titulo: "Foto del documento",
    consejo: "El documento completo y derecho, que se lean el nombre y la fecha de nacimiento.",
  },
  reverso: {
    titulo: "Documento por detrás",
    consejo: "La parte de atrás, completa y derecha. En la TI ahí está la fecha de nacimiento.",
  },
};

function Ejemplo({ tipo }: { tipo: TipoFoto }) {
  // Dibujo de ejemplo de cómo debe verse la foto.
  return tipo === "cara" ? (
    <svg viewBox="0 0 60 60" className="h-12 w-12 text-navy/30" aria-hidden="true">
      <circle cx="30" cy="22" r="11" fill="currentColor" />
      <path d="M10 56c2-12 10-18 20-18s18 6 20 18z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 60 60" className="h-12 w-12 text-navy/30" aria-hidden="true">
      <rect x="4" y="14" width="52" height="32" rx="4" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="18" cy="28" r="6" fill="currentColor" />
      <rect x="29" y="23" width="21" height="3" rx="1.5" fill="currentColor" />
      <rect x="29" y="30" width="15" height="3" rx="1.5" fill="currentColor" />
      <rect x="10" y="38" width="40" height="3" rx="1.5" fill="currentColor" />
    </svg>
  );
}

/**
 * URL local (blob) de una foto guardada. Se baja con el token: no hay URL
 * pública. `null` mientras carga; `fallo` si no se pudo bajar.
 */
export function useFotoUrl(inscripcionId: number, persona: Persona, tipo: TipoFoto) {
  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  // updated_at cambia con cada subida: así se baja la foto nueva y no la vieja.
  const version = persona.updated_at;

  useEffect(() => {
    let activo = true;
    let creada: string | null = null;
    setFallo(false);
    inscripcionesApi
      .verFoto(inscripcionId, persona.id, tipo)
      .then((blob) => {
        if (!activo) return;
        creada = URL.createObjectURL(blob);
        setUrl(creada);
      })
      .catch(() => activo && setFallo(true));
    return () => {
      activo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [inscripcionId, persona.id, tipo, version]);

  return { url, fallo };
}

/** La miniatura de una foto guardada. */
function Miniatura({
  inscripcionId,
  persona,
  tipo,
}: {
  inscripcionId: number;
  persona: Persona;
  tipo: TipoFoto;
}) {
  const { url, fallo } = useFotoUrl(inscripcionId, persona, tipo);
  if (fallo) {
    return <span className="px-2 text-center text-xs text-navy/50">Foto guardada ✓</span>;
  }
  if (!url) return <span className="h-5 w-5 animate-spin rounded-full border-2 border-gold border-t-transparent" />;
  return <img src={url} alt={TEXTOS[tipo].titulo} className="h-full w-full object-cover" />;
}

export function FotoPersona({
  inscripcionId,
  persona,
  tipo,
  editable,
  onSubida,
}: {
  inscripcionId: number;
  persona: Persona;
  tipo: TipoFoto;
  editable: boolean;
  onSubida: (persona: Persona) => void;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<"revisando" | "subiendo" | null>(null);
  const subiendo = estado !== null;
  const [error, setError] = useState<string | null>(null);
  // Foto elegida que la revisión automática marcó: espera a que el
  // entrenador decida si toma otra o la usa igual.
  const [pendiente, setPendiente] = useState<{ archivo: File; avisos: string[]; vista: string } | null>(null);

  const descartar = () =>
    setPendiente((p) => {
      if (p) URL.revokeObjectURL(p.vista);
      return null;
    });
  useEffect(() => () => {
    if (pendiente) URL.revokeObjectURL(pendiente.vista);
  }, [pendiente]);

  const subir = async (archivo: File) => {
    setEstado("subiendo");
    try {
      const lista = await prepararFoto(archivo, tipo);
      onSubida(await inscripcionesApi.subirFoto(inscripcionId, persona.id, tipo, lista));
    } catch (err) {
      setError(err instanceof FotoInvalida ? err.message : getErrorMessage(err));
    } finally {
      setEstado(null);
    }
  };
  const tiene = tieneFoto(persona, tipo);
  const { titulo, consejo } = TEXTOS[tipo];

  const alElegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    // Se limpia para que elegir la MISMA foto otra vez vuelva a disparar el cambio.
    e.target.value = "";
    if (!archivo) return;
    setError(null);
    descartar();
    setEstado("revisando");
    const avisos = await revisarFoto(archivo, tipo);
    if (avisos.length > 0) {
      setEstado(null);
      setPendiente({ archivo, avisos, vista: URL.createObjectURL(archivo) });
      return;
    }
    await subir(archivo);
  };

  return (
    <div className="flex gap-3">
      <div
        className={cn(
          "flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2",
          tiene ? "border-emerald-500 bg-white" : "border-dashed border-navy/20 bg-navy/5",
        )}
      >
        {tiene ? (
          <Miniatura inscripcionId={inscripcionId} persona={persona} tipo={tipo} />
        ) : (
          <Ejemplo tipo={tipo} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-navy">
          {titulo} {tiene ? <span className="text-emerald-600">✓</span> : <span className="text-amber-600">· falta</span>}
        </p>
        {/* El consejo sirve al tomar la foto; en la vista de solo lectura se repetía en cada persona. */}
        {editable && <p className="mt-0.5 text-xs text-navy/60">{consejo}</p>}
        {editable && (
          <>
            {/* Sin `capture`: así el celular ofrece «Tomar foto» o elegir de la galería. */}
            <input
              ref={input}
              id={inputId}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={alElegir}
              disabled={subiendo}
              aria-label={`${tiene ? "Cambiar" : "Tomar o elegir"} ${titulo.toLowerCase()}`}
            />
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={subiendo}
              className={cn(
                "mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60",
                tiene ? "border border-navy/20 text-navy hover:bg-navy/5" : "bg-navy text-cream hover:bg-navy/90",
              )}
            >
              {subiendo ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  {estado === "revisando" ? "Revisando la foto…" : "Subiendo…"}
                </>
              ) : (
                <>
                  {tiene ? "Cambiar foto" : "Tomar o elegir foto"}
                </>
              )}
            </button>
          </>
        )}
        {pendiente && (
          <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2" role="alert">
            <div className="flex gap-2">
              <img src={pendiente.vista} alt="La foto que elegiste" className="h-16 w-16 shrink-0 rounded object-cover" />
              <ul className="min-w-0 flex-1 list-disc space-y-1 pl-4 text-xs text-amber-900">
                {pendiente.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  descartar();
                  input.current?.click();
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-navy px-3 text-sm font-semibold text-cream hover:bg-navy/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                Tomar otra
              </button>
              <button
                type="button"
                onClick={() => {
                  const { archivo } = pendiente;
                  descartar();
                  void subir(archivo);
                }}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-navy/20 px-3 text-sm font-semibold text-navy hover:bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                Usar esta igual
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="mt-1 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
