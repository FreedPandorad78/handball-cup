import { Link, Outlet, useNavigate } from "react-router-dom";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { enlaceWhatsApp } from "../lib/inscripcion";
import { LOGO_MHC } from "../lib/marca";
import { useSitio } from "../context/SitioContext";

/** Botón de ayuda por WhatsApp a la organización (si hay número configurado). */
export function AyudaWhatsApp({ mensaje, className = "" }: { mensaje: string; className?: string }) {
  const { contacto } = useSitio();
  const href = enlaceWhatsApp(mensaje, contacto.whatsapp);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${className}`}
    >
      Ayuda
    </a>
  );
}

/** Panel del entrenador: pocas opciones, letra grande, ayuda siempre a mano. */
export function EntrenadorLayout() {
  const { username, logout } = useAuth();
  const navigate = useNavigate();

  const salir = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/entrenador" className="flex min-w-0 items-center gap-2">
            <img src={LOGO_MHC} alt="MHC" className="h-10 w-auto" />
            <span className="heading truncate text-lg leading-none">Mis equipos</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <AyudaWhatsApp mensaje={`Hola, soy entrenador (${username ?? ""}) y necesito ayuda con la inscripción.`} />
            <Button
              variant="outline"
              size="sm"
              onClick={salir}
              className="border-cream/40 bg-transparent text-cream hover:bg-white/15 hover:text-cream focus-visible:ring-cream focus-visible:ring-offset-navy"
            >
              Salir
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <LimiteDeRuta>
          <Outlet />
        </LimiteDeRuta>
      </main>

      <footer className="space-y-1 py-4 text-center text-xs text-navy/50">
        {username && <p>Entraste como {username}</p>}
        <p>
          <Link to="/privacidad" className="underline hover:text-gold-dark">
            Política de privacidad
          </Link>
          {" · "}
          <Link to="/" className="hover:text-gold-dark">
            Sitio del torneo
          </Link>
        </p>
      </footer>
    </div>
  );
}
