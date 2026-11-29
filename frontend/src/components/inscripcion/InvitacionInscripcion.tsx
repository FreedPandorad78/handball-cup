import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { inscripcionesApi } from "../../api/inscripcionesApi";

/**
 * «Inscribe tu equipo» en la portada, SOLO mientras las inscripciones están
 * abiertas. Si la consulta falla no muestra nada: la portada no depende de
 * esto.
 */
export function InvitacionInscripcion({ className = "" }: { className?: string }) {
  const [abiertas, setAbiertas] = useState(false);

  useEffect(() => {
    let activo = true;
    inscripcionesApi
      .estado()
      .then((e) => activo && setAbiertas(e.abiertas))
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  if (!abiertas) return null;

  return (
    <section
      className={`flex flex-col items-center gap-3 rounded-2xl bg-navy p-5 text-center text-cream sm:flex-row sm:justify-between sm:text-left ${className}`}
    >
      <div>
        <p className="heading text-2xl text-gold">¡Inscripciones abiertas!</p>
        <p className="text-sm text-cream/80">¿Eres entrenador? Inscribe a tu equipo desde el celular.</p>
      </div>
      <Link
        to="/inscripcion"
        className="inline-flex min-h-[48px] items-center rounded-xl bg-gold px-6 text-base font-semibold text-navy hover:bg-gold-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
      >
        Inscribe tu equipo
      </Link>
    </section>
  );
}
