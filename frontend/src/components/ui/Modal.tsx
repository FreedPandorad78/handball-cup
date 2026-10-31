import type { ReactNode } from "react";
import { useEffect, useId, useRef } from "react";
import { Button } from "./Button";

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Ventanas abiertas, de la más vieja a la más nueva. Escape y el atrapado del
// foco solo actúan sobre la de arriba: con una confirmación abierta encima de
// un formulario, Escape cerraba las dos y se perdía lo escrito.
const pila: symbol[] = [];

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const tituloId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Las páginas pasan onClose como flecha nueva en cada render: con un ref el
  // efecto no se re-suscribe (ni re-enfoca) con cada tecla.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // El clic que cierra tiene que EMPEZAR en el fondo. Si no, seleccionar texto
  // en un campo y soltar el mouse fuera cerraba el formulario.
  const pulsoEnFondo = useRef(false);

  useEffect(() => {
    if (!open) return;
    const yo = Symbol("modal");
    pila.push(yo);
    const enCima = () => pila[pila.length - 1] === yo;

    // Foco: al primer campo del formulario, o al panel si no hay campos (en
    // una confirmación de borrado no conviene dejarlo sobre "Eliminar").
    const previo = document.activeElement as HTMLElement | null;
    const p = panel.current;
    if (p && !p.contains(document.activeElement)) {
      const campo = p.querySelector<HTMLElement>(
        "input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
      );
      (campo ?? p).focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (!enCima() || e.defaultPrevented) return;
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !p) return;
      // Tab no sale de la ventana: da la vuelta entre sus controles.
      const lista = [...p.querySelectorAll<HTMLElement>(ENFOCABLES)];
      if (lista.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === primero || activo === p)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    // Sin scroll del fondo mientras la ventana está abierta.
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      const i = pila.indexOf(yo);
      if (i >= 0) pila.splice(i, 1);
      if (pila.length === 0) document.body.style.overflow = overflowPrevio;
      // Al cerrar, el foco vuelve al botón que la abrió.
      if (previo && document.contains(previo)) previo.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        pulsoEnFondo.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pulsoEnFondo.current && e.target === e.currentTarget) onClose();
        pulsoEnFondo.current = false;
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-cream p-5 shadow-xl outline-none sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 id={tituloId} className="heading text-2xl text-navy">
            {title}
          </h3>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Cerrar"
            className="text-navy/60"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
