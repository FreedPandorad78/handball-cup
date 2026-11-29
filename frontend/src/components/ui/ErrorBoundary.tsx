import { Component, Suspense, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "./Button";
import { LoadingState } from "./LoadingState";
import { LOGO_MHC } from "../../lib/marca";
import { DESARROLLADOR, mailtoSoporte } from "../../lib/social";
import { totalPendientes } from "../../lib/colaEnvios";

/**
 * Última red de seguridad de la interfaz.
 *
 * Sin esto, cualquier error de render —un campo que llega null donde el código
 * esperaba un objeto, un id que no existe— desmonta el árbol entero y deja la
 * pantalla EN BLANCO. Para el público es un sitio roto sin explicación; para el
 * planillero, en medio de un partido, es peor: no sabe si perdió lo anotado ni
 * a quién avisarle.
 *
 * Tiene que ser una clase: `componentDidCatch` no existe como hook.
 *
 * Lo que NO hace: capturar errores dentro de callbacks asíncronos (un `onClick`
 * que revienta, una promesa rechazada). React no los enruta acá. Para esos
 * está `getErrorMessage` en las vistas.
 */

interface Props {
  children: ReactNode;
  /**
   * Cuando cambia, el boundary se rearma solo. Se le pasa la ruta: así,
   * navegando a otra página la app se recupera sin recargar.
   */
  resetKey?: string;
  /** Texto extra según dónde esté montado (planilla, panel, público). */
  contexto?: string;
  /**
   * Montado dentro de un layout (ya hay cabecera y pie en pantalla). Ocupa
   * menos alto: con min-h-screen quedaba un vacío enorme bajo la cabecera.
   */
  anidado?: boolean;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: Props) {
    // Cambió la ruta: lo que se rompió ya no está en pantalla, se reintenta.
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Queda en la consola del navegador: es lo único que tenemos para
    // diagnosticar desde un celular prestado en la tribuna.
    console.error("[MHC] Error no capturado:", error, info.componentStack);
  }

  private reintentar = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const pendientes = totalPendientes();
    const detalle = [
      this.props.contexto ? `Contexto: ${this.props.contexto}` : "",
      `Error: ${error.message || error.name || "desconocido"}`,
    ]
      .filter(Boolean)
      .join("\n");
    const mailto = mailtoSoporte(detalle);

    return (
      <div
        className={`flex flex-col items-center justify-center bg-cream px-6 text-center ${
          this.props.anidado ? "min-h-[55vh] py-10" : "min-h-screen py-12"
        }`}
        role="alert"
      >
        <img src={LOGO_MHC} alt="" className="mb-6 h-14 w-auto opacity-80" />

        <h1 className="heading text-3xl text-navy">Algo se rompió</h1>
        <p className="mt-2 max-w-md text-sm text-navy/70">
          No es culpa tuya: falló la aplicación. Puedes reintentar aquí mismo o
          volver al inicio.
        </p>

        {pendientes > 0 && (
          <p className="mt-4 max-w-md rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm font-medium text-navy">
            Tienes {pendientes} registro{pendientes === 1 ? "" : "s"} sin
            confirmar, pero {pendientes === 1 ? "quedó guardado" : "quedaron guardados"}{" "}
            en este dispositivo. No se {pendientes === 1 ? "perdió" : "perdieron"}: se
            {pendientes === 1 ? " enviará" : " enviarán"} solos al volver a la planilla.
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button variant="primary" onClick={this.reintentar}>
            Reintentar
          </Button>
          {/* Enlace duro y no <Link>: si lo que falló fue el router, un Link no
              llega a ninguna parte. */}
          <a
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-navy/25 px-4 text-sm font-semibold text-navy transition-colors hover:bg-navy/5"
          >
            Ir al inicio
          </a>
          <Button variant="ghost" onClick={() => window.location.reload()}>
            Recargar
          </Button>
        </div>

        {mailto && (
          <p className="mt-6 text-xs text-navy/60">
            ¿Se repite?{" "}
            <a className="font-semibold underline" href={mailto}>
              Reportarlo a {DESARROLLADOR.nombre}
            </a>{" "}
            — el mensaje ya lleva los datos técnicos.
          </p>
        )}

        {/* El mensaje crudo, plegado: sirve para copiar y pegar en el reporte
            sin llenar de ruido la pantalla de quien solo quiere seguir. */}
        <details className="mt-6 max-w-lg text-left">
          <summary className="cursor-pointer text-xs text-navy/50">
            Detalle técnico
          </summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-navy/5 p-3 text-[11px] leading-relaxed text-navy/70">
            {error.message || String(error)}
          </pre>
        </details>
      </div>
    );
  }
}

/**
 * Boundary consciente de la ruta: al navegar a otra página se rearma solo.
 *
 * Va por dentro de cada layout, envolviendo el <Outlet/>, para que un error en
 * UNA página no se lleve puesta la cabecera ni la navegación — el usuario
 * puede tocar otra sección y seguir. El boundary global de App.tsx queda como
 * respaldo para lo que se rompa por fuera de las rutas.
 */
export function LimiteDeRuta({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname} contexto={pathname} anidado>
      {/* El Suspense va DENTRO del boundary, no al revés: las páginas del panel
          se cargan como chunk aparte, y si ese chunk no llega —señal que se
          corta al navegar, que en el coliseo es la norma— el fallo sube como
          error de render. Así lo atrapa la pantalla de error con su botón de
          reintentar, en vez de dejar la vista colgada en el spinner. */}
      <Suspense fallback={<LoadingState label="Cargando…" />}>{children}</Suspense>
    </ErrorBoundary>
  );
}
