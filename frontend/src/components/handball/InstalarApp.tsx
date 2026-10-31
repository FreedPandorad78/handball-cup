import { useEffect, useState } from "react";
import {
  esIOS,
  esModoApp,
  instalar,
  puedeInstalar,
  recienInstalada,
  suscribir,
} from "../../lib/instalacion";
import { Button } from "../ui/Button";

const CLAVE = "mhc_instalar_oculto_hasta";
const TREINTA_DIAS = 30 * 24 * 60 * 60 * 1000;

// localStorage puede fallar (incógnito, almacenamiento bloqueado): en ese caso
// el aviso simplemente vuelve a salir, no rompe nada.
function ocultoAhora(): boolean {
  try {
    return Number(localStorage.getItem(CLAVE) ?? 0) > Date.now();
  } catch {
    return false;
  }
}
function ocultarPorUnTiempo() {
  try {
    localStorage.setItem(CLAVE, String(Date.now() + TREINTA_DIAS));
  } catch {
    /* sin almacenamiento: se oculta solo por esta visita */
  }
}

/**
 * Invita a instalar la página como app en el celular.
 *
 * Android y Chrome de escritorio: botón que abre el diálogo nativo.
 * iPhone/iPad: Apple no permite ese botón, así que se explica cómo hacerlo.
 * No aparece si ya está instalada o si la persona dijo "Ahora no" (30 días).
 */
export function InstalarApp({ className = "" }: { className?: string }) {
  const [, forzar] = useState(0);
  const [cerrado, setCerrado] = useState(ocultoAhora);

  useEffect(() => suscribir(() => forzar((n) => n + 1)), []);

  if (cerrado || esModoApp() || recienInstalada()) return null;

  const android = puedeInstalar();
  const ios = !android && esIOS();
  if (!android && !ios) return null;

  const cerrar = () => {
    ocultarPorUnTiempo();
    setCerrado(true);
  };

  return (
    <aside
      aria-label="Instalar la app"
      className={`flex items-start gap-3 rounded-xl border border-gold/40 bg-white p-4 shadow-card ${className}`}
    >
      <img src="/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-navy">Lleva el torneo en tu celular</p>
        {android ? (
          <p className="mt-0.5 text-sm text-navy/70">
            Instálala como app: se abre desde su ícono, a pantalla completa.
          </p>
        ) : (
          <p className="mt-0.5 text-sm text-navy/70">
            En Safari, toca <strong>Compartir</strong>{" "}
            <span aria-hidden="true">(el cuadro con la flecha ↑)</span> y luego{" "}
            <strong>Agregar a inicio</strong>.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {android && (
            <Button
              size="sm"
              onClick={async () => {
                const ok = await instalar();
                if (!ok) cerrar();
              }}
            >
              Instalar app
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={cerrar}>
            {android ? "Ahora no" : "Entendido"}
          </Button>
        </div>
      </div>
    </aside>
  );
}
