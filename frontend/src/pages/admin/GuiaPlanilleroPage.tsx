import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components/ui/Card";
import { usePanelRutas } from "../../hooks/usePanelRutas";
import { useAuth } from "../../hooks/useAuth";
import { CONTACTO, DESARROLLADOR, mailtoSoporte } from "../../lib/social";

function Paso({
  numero,
  titulo,
  children,
}: {
  numero: number;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-cream">
        {numero}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="font-bold text-navy">{titulo}</h3>
        <div className="mt-1 space-y-1.5 text-sm text-navy/70">{children}</div>
      </div>
    </li>
  );
}

function Seccion({
  eyebrow,
  titulo,
  children,
}: {
  eyebrow: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section>
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-dark">
        {eyebrow}
      </p>
      <h2 className="heading mt-1 text-2xl text-navy sm:text-3xl">{titulo}</h2>
      <Card className="mt-3 p-4 sm:p-5">{children}</Card>
    </section>
  );
}

function Faq({ pregunta, children }: { pregunta: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="border-b border-navy/10 last:border-0">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <span className="text-sm font-semibold text-navy">{pregunta}</span>
        <span
          className={`shrink-0 text-navy/40 transition-transform ${abierto ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
      {abierto && (
        <div className="pb-3 text-sm text-navy/70">{children}</div>
      )}
    </div>
  );
}

const Tecla = ({ children }: { children: ReactNode }) => (
  <span className="rounded-md bg-navy/10 px-1.5 py-0.5 font-semibold text-navy">
    {children}
  </span>
);

export function GuiaPlanilleroPage() {
  const rutas = usePanelRutas();
  const { puedeGestionar } = useAuth();

  return (
    <div className="space-y-8 pb-4">
      <header>
        <h1 className="heading text-4xl text-navy sm:text-5xl">
          Guía del planillero
        </h1>
        <p className="mt-2 text-sm text-navy/70">
          Todo lo que necesitas para llevar el acta en cancha, en orden.
        </p>
        <Link
          to={rutas.planilla}
          className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gold px-5 text-sm font-semibold text-navy transition-colors hover:bg-gold-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-navy"
        >
          Ir a la planilla
        </Link>
      </header>

      <Seccion eyebrow="Paso 1" titulo="Antes del partido">
        <ol className="space-y-4">
          <Paso numero={1} titulo="La mesa son dos: anotador y cronometrista">
            <p>
              El organizador asigna a los <strong>dos planilleros</strong> de cada
              partido: uno como <strong>anotador</strong> (goles y sanciones) y
              otro como <strong>cronometrista</strong> (reloj, tiempos muertos y
              exclusiones). El acta se firma con los dos nombres, así que no hace
              falta escribir ninguno al cerrarla.
            </p>
            {puedeGestionar ? (
              <p>
                Como organizador asignas la mesa desde{" "}
                <Link to="/admin/partidos" className="font-semibold text-gold-dark hover:underline">
                  Partidos
                </Link>{" "}
                → botón <Tecla>Mesa</Tecla>, y en la planilla ves todos los
                partidos, no solo los tuyos.
              </p>
            ) : (
              <p>
                En la planilla{" "}
                <strong>solo vas a ver los partidos de tu mesa</strong>. Si el
                partido que te toca no aparece, pídele al organizador que te
                asigne.
              </p>
            )}
          </Paso>
          <Paso numero={2} titulo="Verifica que es el partido correcto">
            <p>
              En la lista elige el partido por <strong>categoría, hora y cancha</strong>.
              Hay equipos con el mismo nombre en distintas categorías, así que no
              te guíes solo por el nombre.
            </p>
          </Paso>
          <Paso numero={3} titulo="Revisa los planteles y dorsales">
            <p>
              Confirma que los jugadores en pantalla coinciden con los que están
              en cancha. Si falta alguien o un dorsal no cuadra,{" "}
              <strong>avisa al organizador</strong>: los jugadores solo los puede
              crear o corregir un admin.
            </p>
          </Paso>
          <Paso numero={4} titulo="Inicia el partido">
            <p>
              El botón <Tecla>Iniciar</Tecla> pasa el partido de{" "}
              <Tecla>PROGRAMADO</Tecla> a <Tecla>EN CURSO</Tecla>. Hasta que no lo
              hagas, el sistema no deja registrar nada.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Paso 2" titulo="Durante el partido">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Ajusta el minuto ANTES de tocar al jugador">
            <p>
              El minuto es global: el que esté en pantalla es el que se guarda.
              Usa <Tecla>−</Tecla> y <Tecla>+</Tecla> (mantén presionado para ir
              rápido) o escribilo directo.
            </p>
            <p className="mt-2">
              Al iniciar el 2do tiempo el minuto salta solo al comienzo de esa
              mitad (por ejemplo, al 25 si cada tiempo dura 25), y ya no deja
              elegir minutos del 1er tiempo.
            </p>
          </Paso>
          <Paso numero={2} titulo="Registrá un gol">
            <p>
              Con el modo en <Tecla>Gol</Tecla>, toca al jugador que anotó. El
              marcador se actualiza solo.
            </p>
          </Paso>
          <Paso numero={3} titulo="Registrá una sanción">
            <p>
              Cambia el modo a <Tecla>Sanción</Tecla> y toca al jugador: se abre el
              menú con <strong>Amonestación</strong> (🟨),{" "}
              <strong>Exclusión 2 min</strong> (⏱️) y{" "}
              <strong>Descalificación</strong> (🟥).
            </p>
          </Paso>
          <Paso numero={4} titulo="Tiempos muertos">
            <p>
              Cada equipo tiene <strong>máximo 3</strong>. El botón se bloquea al
              llegar al tercero.
            </p>
          </Paso>
          <Paso numero={5} titulo="¿Te equivocaste? Deshaz enseguida">
            <p>
              <Tecla>Deshacer</Tecla> borra el <strong>último evento que registraste tú</strong>
              (no toca lo que anotó el otro planillero de la mesa). Usalo en el momento: si registrás otras cosas encima, tendrás que
              deshacerlas también para llegar al error.
            </p>
          </Paso>
          <Paso numero={6} titulo="Si se cae la señal, sigue registrando">
            <p>
              Lo que no se pueda enviar queda <strong>guardado en el celular</strong>{" "}
              y se reintenta solo cuando vuelve la conexión. Vas a ver una franja
              amarilla con cuántos registros faltan y los eventos pendientes
              marcados como <strong>«sin enviar»</strong> en la línea de tiempo.
            </p>
            <p>
              No cierres la app ni cambies de partido con registros pendientes, y{" "}
              <strong>no vuelvas a anotar el mismo gol</strong>: ya está guardado.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Paso 3" titulo="Entre tiempos">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Finaliza el 1er tiempo">
            <p>
              Al terminar la primera mitad toca{" "}
              <Tecla>Finalizar 1er tiempo</Tecla>. El marcador de esa mitad queda{" "}
              <strong>congelado</strong> y después aparece en el acta como
              parcial.
            </p>
          </Paso>
          <Paso numero={2} titulo="En el descanso no se registra nada">
            <p>
              La planilla se bloquea a propósito. Si intentas registrar un evento,
              el sistema lo rechaza.
            </p>
          </Paso>
          <Paso numero={3} titulo="Inicia el 2do tiempo">
            <p>
              Toca <Tecla>Iniciar 2do tiempo</Tecla> cuando arranque la segunda
              mitad. Ahí se reactivan los botones.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Paso 4" titulo="Cierre del acta">
        <ol className="space-y-4">
          <Paso numero={1} titulo="Revisa la línea de tiempo">
            <p>
              Antes de cerrar, repasa los eventos registrados. Una vez
              finalizado, <strong>tú ya no puedes corregirlo</strong>: el acta
              cerrada solo la reabre un organizador, y queda constancia del
              motivo en las observaciones.
            </p>
          </Paso>
          <Paso numero={2} titulo="Completa los datos obligatorios">
            <p>
              El sistema exige <strong>exactamente 2 árbitros</strong>. La firma
              del acta sale sola de la mesa asignada; solo se pide escribir un
              nombre si el partido no tiene mesa.
            </p>
          </Paso>
          <Paso numero={3} titulo="No queden registros sin enviar">
            <p>
              Si la franja amarilla muestra pendientes, el cierre se bloquea:
              publicar el acta con goles sin enviar daría un marcador
              equivocado. Toca <Tecla>Reintentar</Tecla> hasta que quede en cero.
            </p>
          </Paso>
          <Paso numero={4} titulo="Finaliza el partido">
            <p>
              Al finalizar, el marcador y las estadísticas se publican al público.
              Antes de eso nadie ve el resultado.
            </p>
          </Paso>
        </ol>
      </Seccion>

      <Seccion eyebrow="Importante" titulo="Reglas que aplica el sistema solo">
        <ul className="space-y-3 text-sm text-navy/75">
          <li className="flex gap-2">
            <span aria-hidden="true">🟥</span>
            <span>
              <strong>Jugador descalificado queda bloqueado.</strong> No podrás
              registrarle más goles ni sanciones en ese partido.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true">⏱️</span>
            <span>
              <strong>Tercera exclusión = descalificación automática.</strong> Al
              cargar la tercera exclusión de 2 minutos, el sistema genera la roja
              solo. No la registres a mano.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true">🟨</span>
            <span>
              <strong>Una amonestación por jugador.</strong> La segunda amarilla
              al mismo jugador se rechaza.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true">🚫</span>
            <span>
              <strong>Acciones bloqueadas por estado.</strong> No se registra nada
              si el partido está programado, en descanso o finalizado.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true">👁️</span>
            <span>
              <strong>El público no ve nada hasta el final.</strong> Marcador y
              eventos permanecen ocultos mientras el partido está en curso.
            </span>
          </li>
        </ul>
      </Seccion>

      <Seccion eyebrow="Consejos" titulo="Buenas prácticas en cancha">
        <ul className="space-y-2 text-sm text-navy/75">
          <li>
            ✅ <strong>Confirma el minuto antes de tocar al jugador.</strong> Es el
            error más común: registrar con el minuto anterior.
          </li>
          <li>
            ✅ <strong>Usa Deshacer de inmediato.</strong> Corregir después cuesta
            más.
          </li>
          <li>
            ✅ <strong>Verifica el encabezado del partido</strong> cada vez que
            vuelves a la planilla, sobre todo si hay varios en la misma cancha.
          </li>
          <li>
            ✅ <strong>Carga los árbitros al inicio</strong>, no al final: así el
            cierre es rápido.
          </li>
          <li>
            ❌ <strong>No cierres el partido</strong> hasta que el árbitro confirme
            el resultado.
          </li>
        </ul>
      </Seccion>

      <Seccion eyebrow="Dudas" titulo="Preguntas frecuentes">
        <div>
          <Faq pregunta="No aparece el botón para crear un partido, ¿está roto?">
            No. Los partidos los crea el organizador (rol Admin). Tu rol es operar
            el partido: iniciarlo, planillarlo y cerrarlo. Si falta un partido en
            la lista, pídele al organizador que lo cree.
          </Faq>
          <Faq pregunta="Registré un gol al jugador equivocado, ¿qué hago?">
            Toca <strong>Deshacer</strong> enseguida: elimina el último evento que registraste y el
            marcador se recalcula solo. Si ya registraste más eventos encima, tendrás
            que deshacer hacia atrás hasta llegar al error.
          </Faq>
          <Faq pregunta="El sistema no me deja registrar, ¿por qué?">
            Casi siempre es el estado del partido. Revisa que esté{" "}
            <strong>EN CURSO</strong> y que no estés en el descanso. Si el jugador
            está descalificado, tampoco lo dejará.
          </Faq>
          <Faq pregunta="¿Puedo cambiar la hora, la cancha o los equipos?">
            No. Esos son datos estructurales del partido y solo los edita un admin.
            Si algo está mal, avisa antes de iniciar.
          </Faq>
          <Faq pregunta="Cerré el partido por error, ¿se puede reabrir?">
            Desde la planilla no: las transiciones van en un solo sentido
            (PROGRAMADO → EN CURSO → FINALIZADO). Contacta a la organización: el
            administrador del torneo puede reabrir el acta indicando el motivo; el partido vuelve a EN
            CURSO, deja de verse al público y puedes corregir los eventos. Después
            hay que finalizarlo de nuevo.
          </Faq>
          <Faq pregunta="¿Se pierde lo registrado si se me va el internet?">
            No. Lo que no se pueda enviar queda guardado en el celular y se
            reintenta solo cuando vuelve la señal. Vas a ver una franja amarilla
            con cuántos registros faltan, y los eventos pendientes marcados como
            «sin enviar» en la línea de tiempo. No vuelvas a anotar lo mismo: ya
            está guardado. Y no cierres el acta hasta que la franja quede en cero
            (el sistema tampoco te va a dejar).
          </Faq>
        </div>
      </Seccion>

      <Seccion eyebrow="Ayuda" titulo="¿A quién le escribo?">
        <p className="text-sm text-navy/70">
          Son dos canales distintos. Elegir bien te ahorra tiempo.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-navy/10 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-dark">
              Datos del torneo
            </p>
            <h3 className="mt-1 font-bold text-navy">Organizador</h3>
            <p className="mt-2 text-sm text-navy/70">
              Falta un partido o un jugador, un dorsal está mal, hay que reabrir
              un acta, necesitas permisos.
            </p>
            {CONTACTO.email ? (
              <div className="mt-3 space-y-2">
                {CONTACTO.email && (
                  <p className="text-sm text-navy/70">
                    Correo:{" "}
                    <a
                      href={`mailto:${CONTACTO.email}`}
                      className="select-all font-semibold text-navy underline decoration-navy/20 underline-offset-2"
                    >
                      {CONTACTO.email}
                    </a>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-navy/50">
                Contacto por configurar.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-navy/10 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-dark">
              Fallas del sitio
            </p>
            <h3 className="mt-1 font-bold text-navy">
              {DESARROLLADOR.nombre} · Desarrollador
            </h3>
            <p className="mt-2 text-sm text-navy/70">
              La página no carga, un botón no responde, aparece un error en
              pantalla, algo se ve roto.
            </p>
            {DESARROLLADOR.email ? (
              <div className="mt-3 space-y-2">
                {DESARROLLADOR.email && (
                  <>
                    <p className="text-sm text-navy/70">
                      Correo:{" "}
                      <a
                        href={mailtoSoporte(
                          "Estaba en la planilla y ocurrió lo siguiente:",
                        )}
                        className="select-all font-semibold text-navy underline decoration-navy/20 underline-offset-2"
                      >
                        {DESARROLLADOR.email}
                      </a>
                    </p>
                    <p className="text-xs text-navy/50">
                      Cuenta en qué pantalla estabas y qué hiciste justo antes.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-navy/50">
                Contacto por configurar.
              </p>
            )}
          </div>
        </div>
      </Seccion>

      <div className="pt-2 text-center">
        <Link
          to={rutas.planilla}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-navy px-6 text-sm font-semibold text-cream transition-colors hover:bg-navy/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          Ir a la planilla
        </Link>
      </div>
    </div>
  );
}
