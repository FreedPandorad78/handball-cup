import { Link } from "react-router-dom";
import { Faq, Paso, Seccion, Tecla } from "../../components/guia/GuiaPartes";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { AyudaWhatsApp } from "../../layouts/EntrenadorLayout";
import { CATEGORIAS, categoriaLabel } from "../../lib/categories";
import { useSitio } from "../../context/SitioContext";
import type { EstadoInscripcion } from "../../api/inscripcionesApi";

// En la guía cada estado se explica en general (en la página del equipo, el
// texto de «Aprobada» habla de lo que hay «aquí abajo», que acá no aplica).
const ESTADOS: [EstadoInscripcion, string][] = [
  ["BORRADOR", "La estás llenando. Todavía no la ve nadie."],
  ["ENVIADA", "La organización la está revisando."],
  ["OBSERVADA", "Te pidieron un cambio. Corrígelo y vuelve a enviarla."],
  ["APROBADA", "Tu equipo ya está en el torneo."],
];

const boton =
  "inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

/**
 * Guía pública para los entrenadores: cómo inscribir el equipo desde el
 * celular. Es pública a propósito, para mandar el enlace por WhatsApp antes de
 * que la persona tenga cuenta. Las cifras salen de lib/inscripcion, las mismas
 * que usa el formulario: si cambian allá, la guía cambia sola.
 */
export function GuiaEntrenadorPage() {
  const { reglas } = useSitio();
  const { min_jugadores: MIN_JUGADORES, max_jugadores: MAX_JUGADORES, max_asistentes: MAX_ASISTENTES } = reglas;
  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-4">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-dark">
          Medellín Handball Cup
        </p>
        <h1 className="heading mt-1 text-4xl text-navy sm:text-5xl">Guía para entrenadores</h1>
        <p className="mt-2 text-sm text-navy/70">
          Cómo inscribir tu equipo desde el celular. No tiene que ser de una vez:{" "}
          <strong>todo se va guardando</strong>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/inscripcion" className={`${boton} bg-gold text-navy hover:bg-gold-dark`}>
            Inscribir mi equipo
          </Link>
          <Link to="/staff/login" className={`${boton} border border-navy/20 bg-white text-navy hover:bg-navy/5`}>
            Ya tengo cuenta: entrar
          </Link>
        </div>
      </header>

      <Seccion eyebrow="Antes de empezar" titulo="Ten esto a mano">
        <ul className="list-disc space-y-2 pl-5 text-sm text-navy/80 marker:text-gold-dark">
          <li>
            <strong>El código del torneo.</strong> Te lo da la organización con el enlace.
          </li>
          <li>
            <strong>Entre {MIN_JUGADORES} y {MAX_JUGADORES} jugadores</strong> con su nombre completo,
            documento y fecha de nacimiento.
          </li>
          <li>
            <strong>Dos fotos de cada persona:</strong> la cara y el documento. Puedes tomarlas en el
            momento.
          </li>
          <li>
            <strong>Tus datos</strong> como entrenador y, si tienes, los de hasta {MAX_ASISTENTES}{" "}
            asistentes.
          </li>
        </ul>
        <p className="mt-3 text-sm text-navy/70">
          El número de camiseta es opcional: lo puedes poner o cambiar después, cuando el equipo ya
          esté aprobado.
        </p>
        <p className="mt-3 rounded-lg bg-navy/5 p-3 text-xs text-navy/70">
          Categorías: {CATEGORIAS.map(categoriaLabel).join(", ")}. Si tienes equipos en varias
          categorías, inscribe cada uno por separado con la misma cuenta.
        </p>
      </Seccion>

      <Seccion eyebrow="Paso a paso" titulo="Cómo inscribir el equipo">
        <ol className="space-y-5">
          <Paso numero={1} titulo="Crea tu cuenta">
            <p>
              Toca <Tecla>Inscribir mi equipo</Tecla> y llena tus datos. El WhatsApp va con + y el
              indicativo del país: <strong>+57</strong> si es de Colombia.
            </p>
            <p>
              Con tu <strong>correo y contraseña</strong> vas a volver a entrar.
            </p>
          </Paso>
          <Paso numero={2} titulo="Crea el equipo">
            <p>
              Toca <Tecla>Inscribir mi primer equipo</Tecla>, escribe el nombre y elige la categoría.
            </p>
          </Paso>
          <Paso numero={3} titulo="Agrega a los jugadores">
            <p>
              Toca <Tecla>+ Agregar jugador</Tecla>, llena sus datos y luego sube sus dos fotos.
            </p>
            <p>
              ¿No tienes las fotos de alguien? Toca <Tecla>Subir las fotos después</Tecla> y vuelve
              cuando las tengas.
            </p>
          </Paso>
          <Paso numero={4} titulo="Agrega al cuerpo técnico">
            <p>
              En «Cuerpo técnico» toca <Tecla>+ Agregar mis datos</Tecla> y completa tu documento y
              tus fotos. Si tienes asistentes, agrégalos ahí mismo.
            </p>
          </Paso>
          <Paso numero={5} titulo="Revisa y envía">
            <p>
              La página te dice si <strong>falta algo</strong>. Cuando esté completa, toca{" "}
              <Tecla>Enviar inscripción</Tecla>.
            </p>
            <p>Mientras la organización la revisa, no se puede cambiar.</p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Fotos" titulo="Para que no te las devuelvan">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-navy/10 p-3">
            <p className="font-semibold text-navy">Foto de la cara</p>
            <p className="mt-1 text-sm text-navy/70">
              De frente, con buena luz, sin gafas oscuras ni gorra. Como para un carné.
            </p>
          </div>
          <div className="rounded-xl border border-navy/10 p-3">
            <p className="font-semibold text-navy">Foto del documento</p>
            <p className="mt-1 text-sm text-navy/70">
              Completo y derecho, que se lean el nombre y la fecha. Sin flash. La tarjeta de
              identidad y la cédula llevan además una foto <strong>por detrás</strong> (en la TI
              la fecha de nacimiento está atrás).
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-navy/60">
          Si una foto sale borrosa, oscura o sin la cara, la página te avisa para que la repitas.
        </p>
      </Seccion>

      <Seccion eyebrow="Después de enviarla" titulo="Qué significa cada estado">
        {/* Columna fija para la etiqueta: así todos los textos arrancan en la misma línea. */}
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center">
          {ESTADOS.map(([e, texto]) => (
            <div key={e} className="contents">
              <dt>
                <EstadoInscripcionBadge estado={e} />
              </dt>
              <dd className="-mt-2 text-sm text-navy/70 sm:mt-0">{texto}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 border-t border-navy/10 pt-3 text-sm text-navy/70">
          Si te piden un cambio, entra a <strong>Mis equipos</strong> y toca <Tecla>Corregir</Tecla>.
          Cada persona que hay que revisar trae una nota.
        </p>
      </Seccion>

      <Seccion eyebrow="Dudas" titulo="Preguntas frecuentes">
        <Faq pregunta="¿Puedo dejarlo a medias y seguir después?">
          Sí. Todo se guarda mientras lo llenas. Vuelve a entrar con tu correo y contraseña y toca{" "}
          <Tecla>Continuar</Tecla> en tu equipo.
        </Faq>
        <Faq pregunta="¿Cómo vuelvo a entrar?">
          Entra a la página del torneo, toca «Inscribe tu equipo» y luego «Entra aquí», o ve directo a{" "}
          <Link to="/staff/login" className="font-semibold underline">
            entrar
          </Link>
          . Usa tu correo y tu contraseña.
        </Faq>
        <Faq pregunta="Olvidé mi contraseña">
          Escríbele a la organización: te ponen una nueva y te la mandan.
        </Faq>
        <Faq pregunta="Ya la envié y me di cuenta de un error">
          Mientras está «En revisión» no la puedes cambiar tú. Escríbele a la organización y diles qué
          hay que corregir: ellos pueden arreglarlo o devolvértela para que lo hagas.
        </Faq>
        <Faq pregunta="¿Quién ve las fotos y los documentos?">
          Solo la organización del torneo, para verificar a cada persona. En la página pública solo
          aparecen el nombre del equipo y el nombre y número de cada jugador. Lee la{" "}
          <Link to="/privacidad" className="font-semibold underline">
            política de datos
          </Link>
          .
        </Faq>
        <Faq pregunta="¿Y los números de camiseta?">
          Son opcionales al inscribir. Cuando el equipo esté aprobado, entra a <strong>Mis equipos</strong>,
          abre tu equipo y ponlos o cámbialos en «Números de camiseta». Puedes cambiarlos antes de cada
          partido.
        </Faq>
        <Faq pregunta="Un jugador no tiene documento colombiano">
          Elige «Pasaporte» u «Otro documento» y escribe el número tal como aparece en el documento.
        </Faq>
        <Faq pregunta="Dice que las inscripciones están cerradas">
          La organización abre y cierra las inscripciones. Si crees que es un error, escríbeles.
        </Faq>
      </Seccion>

      <div className="space-y-3 rounded-2xl bg-navy p-5 text-center text-cream">
        <p className="heading text-2xl">¿Te quedaste en algún paso?</p>
        <p className="text-sm text-cream/80">Escríbele a la organización y te ayudan.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <AyudaWhatsApp mensaje="Hola, soy entrenador y necesito ayuda para inscribir mi equipo." />
          <Link to="/inscripcion" className={`${boton} bg-gold text-navy hover:bg-gold-dark`}>
            Inscribir mi equipo
          </Link>
        </div>
      </div>
    </div>
  );
}
