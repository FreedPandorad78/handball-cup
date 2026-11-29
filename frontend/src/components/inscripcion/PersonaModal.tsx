import { reglasActuales } from "../../lib/reglas";
import {
  inscripcionesApi,
  type Inscripcion,
  type Persona,
  type TipoPersona,
} from "../../api/inscripcionesApi";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { FotoPersona } from "./FotoPersona";
import { PersonaForm } from "./PersonaForm";
import {
  camisetasOcupadas,
  personasDe,
  TIPO_PERSONA_LABEL,
} from "../../lib/inscripcion";

/** Qué muestra la ventana: alta de alguien nuevo, o una persona ya guardada. */
export type ModoPersona =
  | { modo: "nueva"; tipo: TipoPersona }
  | { modo: "fotos"; personaId: number }
  | { modo: "editar"; personaId: number };

/** Cuántas personas de cada tipo caben (según las reglas del panel). */
function tope(tipo: TipoPersona): number {
  const r = reglasActuales();
  return tipo === "JUGADOR" ? r.max_jugadores : tipo === "ASISTENTE" ? r.max_asistentes : 1;
}

function articulo(tipo: TipoPersona) {
  return tipo === "JUGADOR" ? "un jugador" : tipo === "ENTRENADOR" ? "los datos del entrenador" : "un asistente";
}

/**
 * Alta y edición de una persona en dos pasos: primero los datos (se guardan
 * al tocar el botón) y enseguida las fotos. Así, si se cae la señal en las
 * fotos, lo escrito ya quedó guardado.
 */
export function PersonaModal({
  inscripcion,
  estado,
  onEstado,
  onCambio,
  organizador = false,
}: {
  inscripcion: Inscripcion;
  estado: ModoPersona;
  onEstado: (estado: ModoPersona | null) => void;
  /** Vuelve a pedir la inscripción después de guardar algo. */
  onCambio: () => Promise<void>;
  /** Lo usa la organización: el entrenador no es «tú». */
  organizador?: boolean;
}) {
  const cerrar = () => onEstado(null);
  const persona: Persona | undefined =
    estado.modo === "nueva" ? undefined : inscripcion.personas.find((p) => p.id === estado.personaId);
  const tipo: TipoPersona = estado.modo === "nueva" ? estado.tipo : persona?.tipo ?? "JUGADOR";
  const etiqueta = TIPO_PERSONA_LABEL[tipo].toLowerCase();

  // La persona pudo borrarse en otra pestaña: no hay nada que mostrar.
  if (estado.modo !== "nueva" && !persona) return null;

  // Cada foto se guarda sola al subirse; acá solo se refresca la vista.
  const alSubirFoto = () => {
    void onCambio();
  };

  const fotos = persona && (
    <div className="space-y-4">
      <FotoPersona
        inscripcionId={inscripcion.id}
        persona={persona}
        tipo="cara"
        editable
        onSubida={alSubirFoto}
      />
      <FotoPersona
        inscripcionId={inscripcion.id}
        persona={persona}
        tipo="documento"
        editable
        onSubida={alSubirFoto}
      />
    </div>
  );

  if (estado.modo === "nueva") {
    return (
      <Modal
        open
        title={tipo === "ENTRENADOR" ? (organizador ? "Datos del entrenador" : "Tus datos de entrenador") : `Agregar ${etiqueta}`}
        onClose={cerrar}
      >
        <PersonaForm
          tipo={tipo}
          nombreSugerido={tipo === "ENTRENADOR" ? inscripcion.delegado_nombre ?? "" : ""}
          camisetasOcupadas={camisetasOcupadas(inscripcion.personas)}
          textoGuardar="Guardar y seguir con las fotos"
          onCancelar={cerrar}
          onGuardar={async (datos) => {
            const nueva = await inscripcionesApi.agregarPersona(inscripcion.id, { ...datos, tipo });
            await onCambio();
            onEstado({ modo: "fotos", personaId: nueva.id });
          }}
        />
      </Modal>
    );
  }

  const p = persona as Persona;

  if (estado.modo === "fotos") {
    const quedanCupos = personasDe(inscripcion.personas, p.tipo).length < tope(p.tipo);
    const completas = p.tiene_foto_cara && p.tiene_foto_documento;
    return (
      <Modal open title={`Fotos de ${p.nombre}`} onClose={cerrar}>
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          ✓ Datos guardados. Ahora toma las dos fotos.
        </p>
        {fotos}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant={completas ? "ghost" : "outline"} onClick={cerrar}>
            {completas ? "Listo" : "Subir las fotos después"}
          </Button>
          {completas && quedanCupos && p.tipo !== "ENTRENADOR" && (
            <Button onClick={() => onEstado({ modo: "nueva", tipo: p.tipo })}>
              Agregar {articulo(p.tipo)} más
            </Button>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title={`Editar a ${p.nombre}`} onClose={cerrar}>
      {p.observacion && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">{organizador ? "Se le pidió: " : "La organización dice: "}</span>
          {p.observacion}
        </p>
      )}
      <section aria-label="Fotos" className="mb-6">{fotos}</section>
      <PersonaForm
        tipo={p.tipo}
        inicial={p}
        camisetasOcupadas={camisetasOcupadas(inscripcion.personas, p.id)}
        textoGuardar="Guardar cambios"
        onCancelar={cerrar}
        onGuardar={async (datos) => {
          await inscripcionesApi.actualizarPersona(inscripcion.id, p.id, datos);
          await onCambio();
          cerrar();
        }}
      />
    </Modal>
  );
}
