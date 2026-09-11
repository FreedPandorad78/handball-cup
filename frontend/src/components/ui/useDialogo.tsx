import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Modal } from "./Modal";

/**
 * Reemplazo de `confirm()` y `prompt()` del navegador.
 *
 * Los diálogos nativos bloquean el hilo, no se pueden estilar y en móvil
 * aparecen como una alerta del sistema con el dominio adelante — justo la
 * pantalla desde la que se planilla y se borran cosas.
 *
 * La API es una promesa para que los sitios que lo usan casi no cambien:
 *
 *   if (!(await confirmar({ titulo: "¿Eliminar?" }))) return;
 *
 * El componente `dialogo` hay que renderizarlo una vez en la página.
 */

type Tono = "danger" | "primary" | "secondary";

interface OpcionesConfirmar {
  titulo: string;
  mensaje?: ReactNode;
  /** Texto del botón que acepta. Por defecto «Confirmar». */
  confirmar?: string;
  tono?: Tono;
}

interface OpcionesTexto extends OpcionesConfirmar {
  label: string;
  placeholder?: string;
  /** Si es true, no deja aceptar con el campo vacío. */
  requerido?: boolean;
}

type Peticion =
  | ({ tipo: "confirmar" } & OpcionesConfirmar)
  | ({ tipo: "texto" } & OpcionesTexto);

export function useDialogo() {
  const [peticion, setPeticion] = useState<Peticion | null>(null);
  const [valor, setValor] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Se guarda el `resolve` de la promesa abierta para llamarlo al cerrar.
  const resolver = useRef<((r: unknown) => void) | null>(null);

  const cerrar = useCallback((resultado: unknown) => {
    resolver.current?.(resultado);
    resolver.current = null;
    setPeticion(null);
    setValor("");
    setError(null);
  }, []);

  const abrir = useCallback((p: Peticion) => {
    // Si ya había uno abierto, se cierra en negativo para no dejar promesas
    // colgadas esperando para siempre.
    resolver.current?.(p.tipo === "texto" ? null : false);
    setPeticion(p);
    setValor("");
    setError(null);
    return new Promise((resolve) => {
      resolver.current = resolve as (r: unknown) => void;
    });
  }, []);

  const confirmar = useCallback(
    (opciones: OpcionesConfirmar) =>
      abrir({ tipo: "confirmar", ...opciones }) as Promise<boolean>,
    [abrir],
  );

  const pedirTexto = useCallback(
    (opciones: OpcionesTexto) =>
      abrir({ tipo: "texto", ...opciones }) as Promise<string | null>,
    [abrir],
  );

  const aceptar = () => {
    if (peticion?.tipo === "texto") {
      if (peticion.requerido && !valor.trim()) {
        setError("Este campo es obligatorio.");
        return;
      }
      cerrar(valor.trim());
      return;
    }
    cerrar(true);
  };

  const dialogo = peticion ? (
    <Modal
      open
      title={peticion.titulo}
      onClose={() => cerrar(peticion.tipo === "texto" ? null : false)}
    >
      <div className="space-y-4">
        {peticion.mensaje && (
          <div className="text-sm text-navy/70">{peticion.mensaje}</div>
        )}

        {peticion.tipo === "texto" && (
          <Input
            label={peticion.label}
            value={valor}
            onChange={(e) => {
              setValor(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                aceptar();
              }
            }}
            placeholder={peticion.placeholder}
            error={error ?? undefined}
            autoFocus
          />
        )}

        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => cerrar(peticion.tipo === "texto" ? null : false)}
          >
            Cancelar
          </Button>
          <Button variant={peticion.tono ?? "primary"} onClick={aceptar}>
            {peticion.confirmar ?? "Confirmar"}
          </Button>
        </div>
      </div>
    </Modal>
  ) : null;

  return { confirmar, pedirTexto, dialogo };
}
