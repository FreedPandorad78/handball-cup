import { Link } from "react-router-dom";
import { Faq, Paso, Seccion, Tecla } from "../../components/guia/GuiaPartes";
import { EstadoInscripcionBadge } from "../../components/inscripcion/EstadoInscripcionBadge";
import { AyudaWhatsApp } from "../../layouts/EntrenadorLayout";
import { CATEGORIAS, categoriaLabel } from "../../lib/categories";
import {
  ESTADO_INSCRIPCION,
  MAX_ASISTENTES,
  MAX_CAMISETA,
  MAX_JUGADORES,
  MIN_JUGADORES,
} from "../../lib/inscripcion";
import type { EstadoInscripcion } from "../../api/inscripcionesApi";

const ESTADOS: EstadoInscripcion[] = ["BORRADOR", "ENVIADA", "OBSERVADA", "APROBADA"];

const boton =
  "inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

/**
 * Guía pública para los entrenadores: cómo inscribir el equipo desde el
 * celular. Es pública a propósito, para mandar el enlace por WhatsApp antes de
 * que la persona tenga cuenta. Las cifras salen de lib/inscripcion, las mismas
 * que usa el formulario: si cambian allá, la guía cambia sola.
 */
export function GuiaEntrenadorPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-4">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-dark">
          Medellín Handball Cup
        </p>
        <h1 className="heading mt-1 text-4xl text-navy sm:text-5xl">Guía para entrenadores</h1>
        <p className="mt-2 text-sm text-navy/70">
          Cómo inscribir tu equipo desde el celular, paso a paso. No tiene que ser de una vez:{" "}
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
        <ul className="space-y-3 text-sm text-navy/80">
          <li>
            🔑 <strong>El código del torneo.</strong> Te lo da la organización junto con el enlace.
          </li>
          <li>
            👥 <strong>Entre {MIN_JUGADORES} y {MAX_JUGADORES} jugadores</strong>, y de cada uno: nombre
            completo, número de camiseta (de 1 a {MAX_CAMISETA}), tipo y número de documento, y fecha de
            nacimiento.
          </li>
          <li>
            📸 <strong>Dos fotos de cada persona:</strong> una de la cara y una del documento. Puedes
            tomarlas en el momento con el celular.
          </li>
          <li>
            🧑‍🏫 <strong>Tus datos como entrenador</strong> (también con tus dos fotos) y, si quieres, hasta{" "}
            {MAX_ASISTENTES} asistentes.
          </li>
        </ul>
        <p className="mt-3 rounded-lg bg-navy/5 p-3 text-xs text-navy/70">
          Categorías: {CATEGORIAS.map(categoriaLabel).join(", ")}. Si tienes equipos en varias
          categorías, inscribe cada uno por separado con la misma cuenta.
        </p>
      </Seccion>

      <Seccion eyebrow="Paso a paso" titulo="Cómo inscribir el equipo">
        <ol className="space-y-5">
          <Paso numero={1} titulo="Crea tu cuenta">
            <p>
              Entra al enlace que te mandaron (o toca <Tecla>Inscribir mi equipo</Tecla> aquí arriba) y
              llena: tu nombre completo, tu WhatsApp (con + y el indicativo del país, por ejemplo +57 si es de Colombia), tu correo, una contraseña y el código del torneo.
            </p>
            <p>
              Lee la política de datos, marca la casilla y toca <Tecla>Crear cuenta y empezar</Tecla>.
              Con ese <strong>correo y contraseña</strong> vas a volver a entrar.
            </p>
          </Paso>
          <Paso numero={2} titulo="Crea el equipo">
            <p>
              Toca <Tecla>Inscribir mi primer equipo</Tecla>, escribe el nombre del equipo, elige la
              categoría y toca <Tecla>Crear y seguir</Tecla>.
            </p>
          </Paso>
          <Paso numero={3} titulo="Agrega a los jugadores">
            <p>
              Toca <Tecla>+ Agregar jugador</Tecla>, llena sus datos y toca{" "}
              <Tecla>Guardar y seguir con las fotos</Tecla>. Sube la foto de la cara y la del documento.
            </p>
            <p>
              Luego toca <Tecla>Agregar un jugador más</Tecla> para seguir con el siguiente, o{" "}
              <Tecla>Listo</Tecla> cuando termines. Si no tienes las fotos de alguien, toca{" "}
              <Tecla>Subir las fotos después</Tecla> y vuelve cuando las tengas.
            </p>
          </Paso>
          <Paso numero={4} titulo="Agrega al cuerpo técnico">
            <p>
              Toca <Tecla>Siguiente</Tecla> para pasar a «Cuerpo técnico» y luego{" "}
              <Tecla>+ Agregar mis datos</Tecla>: tu nombre ya viene escrito, completa tu documento,
              tu fecha de nacimiento y tus fotos.
            </p>
            <p>
              Si tienes asistentes, agrégalos con <Tecla>+ Agregar asistente</Tecla> (máximo{" "}
              {MAX_ASISTENTES}).
            </p>
          </Paso>
          <Paso numero={5} titulo="Revisa y envía">
            <p>
              En «Revisar y enviar» la página te dice si <strong>falta algo</strong> y te lleva a
              arreglarlo. Cuando diga <strong>«✓ Está todo completo»</strong>, marca la casilla y toca{" "}
              <Tecla>Enviar inscripción</Tecla>.
            </p>
            <p>
              Después de enviarla ya no puedes cambiarla, mientras la organización la revisa.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Fotos" titulo="Para que no te las devuelvan">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-navy/10 p-3">
            <p className="font-semibold text-navy">🙂 Foto de la cara</p>
            <p className="mt-1 text-sm text-navy/70">
              De frente y con buena luz, sin gafas oscuras ni gorra. Como para un carné.
            </p>
          </div>
          <div className="rounded-xl border border-navy/10 p-3">
            <p className="font-semibold text-navy">🪪 Foto del documento</p>
            <p className="mt-1 text-sm text-navy/70">
              El documento completo y derecho, que se lean el nombre y la fecha de nacimiento. Sin
              reflejos del flash.
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-navy/60">
          No te preocupes por el tamaño: el celular las achica solo antes de subirlas.
        </p>
      </Seccion>

      <Seccion eyebrow="Después de enviarla" titulo="Qué significa cada estado">
        <ul className="space-y-3">
          {ESTADOS.map((e) => (
            <li key={e} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <span className="sm:w-48">
                <EstadoInscripcionBadge estado={e} />
              </span>
              <span className="text-sm text-navy/70">{ESTADO_INSCRIPCION[e].descripcion}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-navy/70">
          Si te piden corregir algo, entra a <strong>Mis equipos</strong> y toca{" "}
          <Tecla>Corregir</Tecla>. Cada persona marcada trae una nota con lo que hay que cambiar.
          Corrígelo y vuelve a enviarla.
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
