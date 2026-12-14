import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Faq, Paso, Seccion, Tecla } from "../../components/guia/GuiaPartes";
import { useAuth } from "../../hooks/useAuth";
import { useSitio } from "../../context/SitioContext";

const Ir = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="font-semibold text-gold-dark underline-offset-2 hover:underline">
    {children}
  </Link>
);

const tarjeta =
  "flex min-h-[64px] flex-col justify-center rounded-xl border border-navy/10 bg-white p-3 shadow-card transition-colors hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

/**
 * Guía del organizador: el torneo en el orden en que se hace, de abrir las
 * inscripciones a bajar los reportes. Desde aquí se llega también a las guías
 * del planillero y del entrenador.
 */
export function GuiaOrganizadorPage() {
  const { isAdmin } = useAuth();
  const { reglas } = useSitio();

  return (
    <div className="space-y-8 pb-4">
      <header>
        <h1 className="heading text-4xl text-navy sm:text-5xl">Guía del organizador</h1>
        <p className="mt-2 text-sm text-navy/70">
          El torneo en el orden en que se hace: inscripciones, revisión, fixture, partidos y reportes.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Link to="/admin/guia-planillero" className={tarjeta}>
            <span className="font-semibold text-navy">Guía del planillero</span>
            <span className="text-xs text-navy/60">Cómo llevar el acta en cancha.</span>
          </Link>
          <Link to="/guia-entrenador" className={tarjeta}>
            <span className="font-semibold text-navy">Guía para entrenadores</span>
            <span className="text-xs text-navy/60">
              Pública: es la que reciben los entrenadores con la invitación.
            </span>
          </Link>
        </div>
      </header>

      <Seccion eyebrow="Etapa 1" titulo="Abrir las inscripciones">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Define el código del torneo y abre">
            <p>
              En <Ir to="/admin/inscripciones">Inscripciones</Ir> escribe el{" "}
              <strong>código del torneo</strong> (por ejemplo MHC2026) y toca{" "}
              <Tecla>Abrir inscripciones</Tecla>. Sin el código nadie puede crear cuenta, así solo se
              inscriben los que invitas.
            </p>
          </Paso>
          <Paso numero={2} titulo="Invita a los entrenadores">
            <p>
              Con las inscripciones abiertas aparece el <strong>mensaje para los entrenadores</strong>,
              con el enlace, el código y la guía paso a paso. Tócalo en{" "}
              <Tecla>Compartir por WhatsApp</Tecla> o <Tecla>Copiar mensaje</Tecla>.
            </p>
          </Paso>
          <Paso numero={3} titulo="Si un entrenador no se las arregla">
            <p>
              Toca <Tecla>+ Inscribir a nombre de un entrenador</Tecla>, elige su cuenta, escribe el
              equipo y llénala tú. Si todavía no tiene cuenta, créasela ahí mismo con{" "}
              <Tecla>¿No aparece? Créale la cuenta aquí</Tecla> y pásale su correo y la contraseña por
              WhatsApp. Funciona aunque las inscripciones estén cerradas.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Etapa 2" titulo="Revisar y aprobar">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Abre cada inscripción «En revisión»">
            <p>
              Arriba de la lista dice cuántas esperan revisión; usa el filtro{" "}
              <Tecla>En revisión</Tecla> para ver solo esas. Si alguna dice{" "}
              <strong>⚠ documento repetido</strong>, ese número de documento ya aparece en otro equipo:
              revisa que no sea la misma persona en dos equipos.
            </p>
            <p>
              Mira la foto de la cara y la del documento de cada persona (tócalas para verlas en
              grande) y que el nombre y la fecha coincidan.
            </p>
          </Paso>
          <Paso numero={2} titulo="Si algo está mal, pide corrección">
            <p>
              En cada persona con un problema toca <Tecla>Marcar para corregir</Tecla> y escribe qué
              falla. Luego <Tecla>Pedir corrección</Tecla>, agrega un mensaje general si quieres y toca{" "}
              <Tecla>Devolver al entrenador</Tecla>. Después usa{" "}
              <Tecla>Avisarle por WhatsApp</Tecla> para que se entere.
            </p>
          </Paso>
          <Paso numero={3} titulo="Si todo está bien, aprueba">
            <p>
              Toca <Tecla>Aprobar equipo</Tecla> y confirma. El equipo y sus jugadores pasan al
              torneo (en la página pública solo salen nombres y camisetas). Avísale con{" "}
              <Tecla>Avisarle por WhatsApp que quedó aprobada</Tecla>.
            </p>
          </Paso>
          <Paso numero={4} titulo="Cierra las inscripciones">
            <p>
              Cuando llegue la fecha límite, toca <Tecla>Cerrar inscripciones</Tecla>. Lo que ya está
              creado no se pierde, y tú puedes seguir completando inscripciones a nombre de los
              entrenadores.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Etapa 3" titulo="Grupos y fixture">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Arma los grupos">
            <p>
              En <Ir to="/admin/fixture">Fixture</Ir>, en cada categoría elige{" "}
              <Tecla>¿Cuántos grupos?</Tecla>: los equipos se sortean parejo. Puedes mover a mano el
              grupo de cualquiera y luego toca <Tecla>Guardar grupos</Tecla>.
            </p>
          </Paso>
          <Paso numero={2} titulo="Días, horas y canchas">
            <p>
              Primer y último día de la fase de grupos (toca un día para dejarlo libre), las canchas,
              la hora del primer y del último partido, los minutos de cada tiempo y cada cuánto
              empieza un partido. Cada equipo juega como máximo un partido por día.
            </p>
          </Paso>
          <Paso numero={3} titulo="Revisa y crea">
            <p>
              Toca <Tecla>Ver cómo queda</Tecla>: muestra todos los partidos día por día{" "}
              <strong>sin guardar nada</strong>. Si algo no cabe, te dice qué cambiar. Cuando te guste,
              toca <Tecla>Crear los partidos</Tecla>.
            </p>
            <p>
              ¿Te equivocaste? Mientras no se haya jugado ningún partido de esa categoría, toca{" "}
              <Tecla>Borrar este fixture para rehacerlo</Tecla>.
            </p>
          </Paso>
          <Paso numero={4} titulo="La fase final se crea a mano">
            <p>
              Cuando terminen los grupos, crea las semifinales y la final en{" "}
              <Ir to="/admin/partidos">Partidos</Ir> → <Tecla>+ Nuevo partido</Tecla>, eligiendo la
              fase y los minutos de cada tiempo.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Etapa 4" titulo="Partidos y planilla">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Crea a los planilleros">
            {isAdmin ? (
              <p>
                En <Ir to="/admin/planilleros">Planilleros</Ir> crea una cuenta para cada persona de
                la mesa y entrégale su usuario y contraseña en privado.
              </p>
            ) : (
              <p>Las cuentas de los planilleros las crea el administrador.</p>
            )}
          </Paso>
          <Paso numero={2} titulo="Asigna la mesa de cada partido">
            <p>
              En <Ir to="/admin/partidos">Partidos</Ir> toca <Tecla>Mesa</Tecla> y elige al planillero
              (y, si hay gente, un segundo de respaldo). Cada planillero solo ve los partidos de su mesa.
            </p>
            <p>
              Para cerrar cada acta la mesa escribe los 2 árbitros; los nombres nuevos se agregan solos a
              la lista de <Ir to="/admin/arbitros">Árbitros</Ir>. Ahí puedes corregir un nombre mal escrito
              o desactivar a quien ya no esté.
            </p>
          </Paso>
          <Paso numero={3} titulo="Inicia el partido">
            <p>
              Cuando los equipos estén en cancha, la mesa toca <Tecla>Iniciar partido</Tecla> en «Tu
              mesa» (o tú en Partidos). Desde ese momento lo planilla en su celular o tablet y el público
              lo ve «En vivo».
            </p>
          </Paso>
          <Paso numero={4} titulo="Cambios de último momento">
            <p>
              Fecha, hora, cancha y fase se cambian siempre con <Tecla>Editar</Tecla>. Los equipos y
              los minutos de cada tiempo, solo antes de iniciar. El sistema no deja poner dos partidos
              en la misma cancha a la misma hora.
            </p>
          </Paso>
          <Paso numero={5} titulo="Si un acta quedó mal">
            {isAdmin ? (
              <p>
                Toca <Tecla>Reabrir acta</Tecla> en el partido, escribe el motivo (queda registrado) y
                corrígela en la planilla. Al cerrarla de nuevo se conserva quién la reabrió y por qué.
              </p>
            ) : (
              <p>
                Pídele al administrador que la reabra: solo él puede hacerlo, y queda registrado el
                motivo.
              </p>
            )}
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Etapa 5" titulo="Reportes">
        <p className="text-sm text-navy/70">
          En <Ir to="/admin/reportes">Reportes</Ir> bajas el <strong>Excel del torneo</strong>{" "}
          (posiciones, goleadores, resultados, jugadores y cada jugada) y las{" "}
          <strong>actas en PDF</strong>, una por una o todas las de un día. Solo cuentan los partidos
          terminados.{" "}
          {isAdmin
            ? "Si alguien más necesita bajarlos, créale en Cuentas una cuenta de Estadísticas: solo ve reportes, nunca documentos ni fotos."
            : "Si alguien más necesita bajarlos, el administrador le puede crear una cuenta de Estadísticas."}
        </p>
      </Seccion>

      <Seccion eyebrow="Dudas" titulo="Preguntas frecuentes">
        <Faq pregunta="Un entrenador olvidó su contraseña">
          {isAdmin ? (
            <>
              En <Ir to="/admin/cuentas">Cuentas</Ir>, sección Entrenador, edita su cuenta y ponle una
              contraseña nueva. Mándasela por WhatsApp.
            </>
          ) : (
            "Abre una de sus inscripciones y toca «¿Olvidó su clave? Ponerle una nueva». Pásasela por WhatsApp."
          )}
        </Faq>
        <Faq pregunta="Un equipo se inscribió en la categoría equivocada">
          Si todavía no está aprobado, pídele corrección al entrenador o cámbiala tú al llenarla. Si ya
          está aprobado y no tiene partidos, cámbiala en <Ir to="/admin/equipos">Equipos</Ir>. Con
          partidos ya armados no se puede: primero hay que borrar el fixture de la categoría.
        </Faq>
        <Faq pregunta="Quiero cambiar a un equipo de grupo después del fixture">
          No se puede mientras tenga partidos de grupos: rompería la tabla. Si no se ha jugado nada,
          borra el fixture de la categoría, cambia los grupos y vuelve a crearlo.
        </Faq>
        <Faq pregunta="Falta un jugador o un número está mal">
          Después de aprobar, los jugadores se corrigen en <Ir to="/admin/jugadores">Jugadores</Ir>. Un
          jugador con goles o sanciones en un acta no se puede borrar.
        </Faq>
        <Faq pregunta={`¿Cuántos jugadores necesita un equipo?`}>
          Mínimo {reglas.min_jugadores} para poder enviar la inscripción, y cada persona con sus dos fotos.
        </Faq>
        <Faq pregunta="¿Quién ve los documentos de identidad?">
          Solo la organización (administrador y organizadores) y el entrenador de ese equipo. Ni los
          planilleros, ni Estadísticas, ni el público.
        </Faq>
      </Seccion>
    </div>
  );
}
