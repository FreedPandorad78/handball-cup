import { useState, type FormEvent } from "react";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import type { Persona, PersonaInput, TipoDocumento, TipoPersona } from "../../api/inscripcionesApi";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { FechaNacimiento } from "./FechaNacimiento";
import {
  fechaDePartes,
  MAX_CAMISETA,
  partesDeFecha,
  TIPO_DOCUMENTO_LABEL,
  TIPOS_DOCUMENTO,
  type PartesFecha,
} from "../../lib/inscripcion";

const OPCIONES_DOCUMENTO = TIPOS_DOCUMENTO.map((t) => ({ value: t, label: TIPO_DOCUMENTO_LABEL[t] }));

/**
 * Datos de una persona (jugador, entrenador o asistente). Las fotos van
 * aparte, después de guardar: necesitan que la persona ya exista.
 */
export function PersonaForm({
  tipo,
  inicial,
  nombreSugerido = "",
  camisetasOcupadas,
  textoGuardar,
  onGuardar,
  onCancelar,
}: {
  tipo: TipoPersona;
  inicial?: Persona | null;
  /** Para el entrenador: su propio nombre, ya escrito. */
  nombreSugerido?: string;
  camisetasOcupadas?: Set<number>;
  textoGuardar: string;
  onGuardar: (datos: PersonaInput) => Promise<void>;
  onCancelar: () => void;
}) {
  const esJugador = tipo === "JUGADOR";
  const [nombre, setNombre] = useState(inicial?.nombre ?? nombreSugerido);
  const [camiseta, setCamiseta] = useState(
    inicial?.numero_camiseta != null ? String(inicial.numero_camiseta) : "",
  );
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumento | "">(
    inicial?.tipo_documento ?? "",
  );
  const [documento, setDocumento] = useState(inicial?.numero_documento ?? "");
  const [fecha, setFecha] = useState<PartesFecha>(partesDeFecha(inicial?.fecha_nacimiento));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const validar = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (nombre.trim().length < 3) e.nombre = "Escribe el nombre completo.";
    if (esJugador) {
      const n = Number(camiseta);
      if (!Number.isInteger(n) || n < 1 || n > MAX_CAMISETA) {
        e.numero_camiseta = `Escribe el número de camiseta (de 1 a ${MAX_CAMISETA}).`;
      } else if (camisetasOcupadas?.has(n)) {
        e.numero_camiseta = `La camiseta ${n} ya la tiene otro jugador.`;
      }
    }
    if (!tipoDocumento) e.tipo_documento = "Elige el tipo de documento.";
    if (documento.replace(/[\s.-]/g, "").length < 4) {
      e.numero_documento = "Escribe el número del documento.";
    }
    if (!fecha.dia || !fecha.mes || !fecha.anio) {
      e.fecha_nacimiento = "Elige el día, el mes y el año.";
    } else if (!fechaDePartes(fecha)) {
      e.fecha_nacimiento = "Esa fecha no existe. Revisa el día y el mes.";
    }
    return e;
  };

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErrorGeneral(null);
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;
    setGuardando(true);
    try {
      await onGuardar({
        nombre: nombre.trim(),
        tipo_documento: tipoDocumento as TipoDocumento,
        numero_documento: documento.trim(),
        fecha_nacimiento: fechaDePartes(fecha) as string,
        ...(esJugador ? { numero_camiseta: Number(camiseta) } : {}),
      });
    } catch (err) {
      const detalles = getErrorDetails(err);
      if (Object.keys(detalles).length > 0) setErrores(detalles);
      setErrorGeneral(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {errorGeneral && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {errorGeneral}
        </div>
      )}
      <div className={esJugador ? "grid grid-cols-[1fr_6rem] gap-3" : ""}>
        <Input
          label="Nombre completo"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          error={errores.nombre}
        />
        {esJugador && (
          <Input
            label="Camiseta"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_CAMISETA}
            value={camiseta}
            onChange={(e) => setCamiseta(e.target.value)}
            error={errores.numero_camiseta}
          />
        )}
      </div>
      <Select
        label="Tipo de documento"
        options={OPCIONES_DOCUMENTO}
        placeholder="Elige…"
        value={tipoDocumento}
        onChange={(e) => setTipoDocumento(e.target.value as TipoDocumento)}
        error={errores.tipo_documento}
      />
      <Input
        label="Número del documento"
        value={documento}
        onChange={(e) => setDocumento(e.target.value)}
        autoComplete="off"
        inputMode={tipoDocumento === "PASAPORTE" || tipoDocumento === "OTRO" ? "text" : "numeric"}
        error={errores.numero_documento}
      />
      <FechaNacimiento valor={fecha} onChange={setFecha} error={errores.fecha_nacimiento} />
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
        <Button type="submit" loading={guardando}>
          {textoGuardar}
        </Button>
      </div>
    </form>
  );
}
