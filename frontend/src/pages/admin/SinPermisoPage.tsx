import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { Card } from "../../components/ui/Card";
import { panelInicial, ROL_LABEL } from "../../lib/roles";

/**
 * 403 amigable. Antes, un planillero que abría una ruta de admin era redirigido
 * en silencio a su planilla: parecía que el enlace estaba roto.
 */
export function SinPermisoPage() {
  const { username, role } = useAuth();
  const rolLabel = role ? ROL_LABEL[role] : "sin rol";

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <Card className="w-full max-w-md p-6 text-center sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-3xl">
          🔒
        </span>
        <h1 className="heading mt-4 text-3xl text-navy">Sección sin acceso</h1>
        <p className="mt-3 text-sm text-navy/70">
          Tu usuario <span className="font-semibold text-navy">{username}</span>{" "}
          tiene rol <span className="font-semibold text-navy">{rolLabel}</span>, que
          no incluye esta sección.
        </p>
        <p className="mt-2 text-sm text-navy/60">
          Si necesitas entrar acá, pídele acceso al administrador del torneo.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            to={panelInicial(role)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gold px-5 text-sm font-semibold text-navy transition-colors hover:bg-gold-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-navy"
          >
            Volver a mi panel
          </Link>
          {role === "PLANILLERO" && (
            <Link
              to="/staff/guia-planillero"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-navy/20 px-5 text-sm font-semibold text-navy transition-colors hover:bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy"
            >
              Ver la guía
            </Link>
          )}
        </div>
      </Card>
    </div>
  );
}
