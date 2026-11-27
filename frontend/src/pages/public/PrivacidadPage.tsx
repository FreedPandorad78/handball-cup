import type { ReactNode } from "react";
import { useSitio } from "../../context/SitioContext";
import { VERSION_POLITICA } from "../../lib/inscripcion";

/**
 * Política de tratamiento de datos de la inscripción (Ley 1581 de 2012).
 *
 * BORRADOR redactado por el equipo de la plataforma a pedido de la
 * organización: falta que ella confirme el nombre legal del responsable (y su
 * NIT) y el plazo de borrado. Si el texto cambia de fondo, subir también
 * VERSION_POLITICA aquí y VERSION_POLITICA_PRIVACIDAD en el backend: cada
 * aceptación queda guardada con la versión que se aceptó.
 */
// Nombre legal, NIT, domicilio y plazo de borrado se editan en el panel
// («Datos del torneo»); mientras estén vacíos se usan estos textos.
const RESPONSABLE = "la organización del Medellín Handball Cup";
const PLAZO = "Las fotos y los documentos se guardan mientras dura el torneo y se borran después de terminado.";

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="heading text-2xl text-navy">{titulo}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-navy/80">{children}</div>
    </section>
  );
}

export function PrivacidadPage() {
  const { contacto, responsable } = useSitio();
  const correo = contacto.email;
  return (
    <article className="mx-auto max-w-2xl space-y-6 rounded-2xl bg-white p-5 shadow-card sm:p-8">
      <header>
        <h1 className="heading text-4xl text-navy">Política de privacidad</h1>
        <p className="text-sm text-navy/60">
          Tratamiento de datos de la inscripción de equipos · Versión {VERSION_POLITICA}
        </p>
      </header>

      <Seccion titulo="En pocas palabras">
        <ul className="list-disc space-y-1 pl-5">
          <li>Pedimos los datos de los jugadores y del cuerpo técnico solo para inscribirlos en el torneo y verificar su identidad y su edad.</li>
          <li>Las fotos y los documentos NO son públicos: solo los ven el entrenador del equipo y la organización.</li>
          <li>En el sitio público solo aparecen el nombre, el número de camiseta y el equipo, como en cualquier torneo.</li>
          <li>No vendemos ni compartimos los datos con nadie.</li>
          <li>Puedes pedir en cualquier momento que los corrijamos o los borremos.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Quién es el responsable">
        <p>
          El responsable del tratamiento de los datos es {responsable.nombre || RESPONSABLE}
          {responsable.nit ? `, identificada con NIT ${responsable.nit}` : ""}, con domicilio en{" "}
          {responsable.domicilio || contacto.ubicacion}.
          {correo && (
            <>
              {" "}Para cualquier consulta sobre tus datos escribe a{" "}
              <a href={`mailto:${correo}`} className="font-semibold underline">
                {correo}
              </a>
              .
            </>
          )}
        </p>
      </Seccion>

      <Seccion titulo="Qué datos pedimos">
        <p>
          <strong>Del entrenador:</strong> nombre, correo, número de WhatsApp y contraseña (guardada cifrada; nadie la puede leer).
        </p>
        <p>
          <strong>De cada jugador, del entrenador y de los asistentes:</strong> nombre completo, tipo y
          número de documento, fecha de nacimiento, número de camiseta (jugadores), una foto de la cara
          y una foto del documento de identidad.
        </p>
      </Seccion>

      <Seccion titulo="Para qué los usamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Inscribir al equipo y armar el fixture, las planillas de los partidos y las estadísticas.</li>
          <li>Verificar la identidad y la edad de cada participante según la categoría.</li>
          <li>Comunicarnos con el entrenador sobre la inscripción y el torneo.</li>
        </ul>
        <p>No usamos los datos para publicidad ni para fines distintos a estos.</p>
      </Seccion>

      <Seccion titulo="Menores de edad">
        <p>
          Muchos participantes son menores de edad. Sus datos se tratan respetando sus derechos y su
          interés superior, como exige la ley. El entrenador, al enviar la inscripción, declara que
          cuenta con la autorización de los padres, madres o acudientes de cada menor para entregar
          estos datos con las finalidades descritas.
        </p>
      </Seccion>

      <Seccion titulo="Cómo los protegemos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Las fotos y los documentos se guardan en un almacenamiento privado, sin enlaces públicos.</li>
          <li>Solo pueden verlos el entrenador del equipo y las personas de la organización con acceso al panel. Cada vez que alguien abre un documento queda registrado.</li>
          <li>Al subir una foto le quitamos los datos ocultos que traen las fotos del celular, como la ubicación.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Cuánto tiempo los guardamos">
        <p>
          {responsable.plazoBorrado || PLAZO} El nombre, el equipo y las estadísticas pueden quedar en el
          historial público del torneo.
        </p>
      </Seccion>

      <Seccion titulo="Tus derechos">
        <p>
          Como titular (o como padre, madre o acudiente de un menor) tienes derecho a conocer, actualizar,
          corregir y pedir que se borren los datos, a revocar la autorización, a pedir prueba de ella y a
          presentar quejas ante la Superintendencia de Industria y Comercio. Para ejercerlos, escríbenos
          {correo ? (
            <>
              {" "}a{" "}
              <a href={`mailto:${correo}`} className="font-semibold underline">
                {correo}
              </a>
            </>
          ) : (
            " por los canales de contacto del torneo"
          )}
          ; te respondemos en los plazos de la ley (10 días hábiles para consultas y 15 para reclamos).
        </p>
        <p className="text-xs text-navy/60">
          Marco legal: Ley Estatutaria 1581 de 2012 y Decreto 1074 de 2015 (Colombia).
        </p>
      </Seccion>
    </article>
  );
}
