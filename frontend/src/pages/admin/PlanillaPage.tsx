import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { partidosApi, tiemposMuertosApi } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { eventosApi, type EventoInput } from "../../api/eventosApi";
import { arbitrosApi } from "../../api/arbitrosApi";
import { getErrorMessage } from "../../api/client";
import type {
  Evento,
  Jugador,
  Partido,
  TiempoMuerto,
  TipoEvento,
} from "../../api/types";
import { ROL_MESA_LABEL, TIPO_EVENTO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../hooks/useAuth";
import {
  confirmarEvento,
  fusionarConServidor,
  validarMinuto,
} from "../../lib/acta";
import { useConexion } from "../../hooks/useConexion";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";
import { usePanelRutas } from "../../hooks/usePanelRutas";
import { camiseta, textoSobre } from "../../lib/format";
import { esFaseDeGrupos, minutosExclusion } from "../../lib/fases";
import {
  MarcaEvento,
  MinutosExclusionContext,
  useMinutosExclusion,
} from "../../components/handball/MarcaEvento";
import { PlanillaInicio } from "./PlanillaInicio";
import { NumerosMesa } from "../../components/planilla/NumerosMesa";

/** «#7» o, si todavía no tiene número, su nombre (un «#s/n» no dice quién fue). */
function quien(jugador: { numero_camiseta: number | null; nombre: string }): string {
  return jugador.numero_camiseta != null ? `#${jugador.numero_camiseta}` : jugador.nombre;
}
import { useWakeLock } from "../../hooks/useWakeLock";
import {
  encolar,
  esFalloTemporal,
  leerCola,
  nuevoId,
  procesarCola,
  quitarDeCola,
  type Envio,
} from "../../lib/colaEnvios";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EventTimeline } from "../../components/handball/EventTimeline";
import { useDialogo } from "../../components/ui/useDialogo";

type Modo = "GOL" | "SANCION";

const TIEMPO_LABEL: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  SEGUNDO_TIEMPO: "2º tiempo",
};

const ETAPA_LABEL: Record<string, string> = {
  PRIMER_TIEMPO: "1er tiempo",
  DESCANSO: "Descanso",
  SEGUNDO_TIEMPO: "2do tiempo",
  FINALIZADO: "Finalizado",
};

interface EstadoJugador {
  goles: number;
  amonestado: boolean;
  exclusiones: number;
  descalificado: boolean;
}

/* ============ Selección de partido ============ */

export function PlanillaPage() {
  // La lista (jugando ahora, hoy con «Iniciar», próximos) vive en PlanillaInicio.
  // El partido abierto va en la dirección (?partido=ID): si se recarga la página
  // a mitad del partido, o se usa «atrás» del celular, vuelve al mismo partido.
  const [params, setParams] = useSearchParams();
  const abierto = Number(params.get("partido")) || null;
  const { role } = useAuth();
  const navigate = useNavigate();
  // Estadísticas entra a la planilla solo a corregir un acta reabierta: al
  // salir vuelve a su lista de verificación, no a la lista de la mesa.
  const esEstadisticas = role === "ESTADISTICAS";

  if (abierto) {
    return (
      <PlanillaActiva
        key={abierto}
        partidoId={abierto}
        onVolver={() =>
          esEstadisticas ? navigate("/reportes/verificacion") : setParams({}, { replace: false })
        }
      />
    );
  }
  if (esEstadisticas) return <Navigate to="/reportes/verificacion" replace />;
  return <PlanillaInicio onAbrir={(p: Partido) => setParams({ partido: String(p.id) })} />;
}

/* ============ Planilla activa ============ */

// Tiempos de la sincronización entre los dos celulares de la mesa. En la prueba
// con dos celulares lo del otro tardaba entre 3 y 45 s en aparecer: el acta se
// releía cada 8 s y un envío fallido esperaba 15 s para reintentarse.
/** Cada cuánto se relee el acta. Si no cambió, el servidor responde 304 sin cuerpo. */
const SYNC_MS = 3000;
/** Cada cuánto se reintenta lo que quedó en la cola (sin señal o servidor caído). */
const COLA_MS = 4000;
/** Espera antes de repetir una relectura descartada por un cambio local. */
const REINTENTO_DESCARTE_MS = 800;

function PlanillaActiva({
  partidoId,
  onVolver,
}: {
  partidoId: number;
  onVolver: () => void;
}) {
  const inicial = useAsync(async () => {
    const acta = await partidosApi.acta(partidoId);
    const [rosterLocal, rosterVisitante, arbitros] = await Promise.all([
      jugadoresApi.list({ equipo_id: acta.partido.equipo_local_id }),
      jugadoresApi.list({ equipo_id: acta.partido.equipo_visitante_id }),
      arbitrosApi.list(),
    ]);
    return { acta, rosterLocal, rosterVisitante, arbitros };
  }, [partidoId]);

  const [partido, setPartido] = useState<Partido | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [tiemposMuertos, setTiemposMuertos] = useState<TiempoMuerto[]>([]);
  const [modo, setModo] = useState<Modo>("GOL");
  // El minuto se recuerda por partido en esta pestaña: una recarga a mitad del
  // partido lo dejaba en 0 y los goles siguientes quedaban mal anotados.
  // Doble toque sin querer sobre el mismo jugador: se ignora el segundo si
  // llega casi junto. (Antes lo evitaba bloquear TODOS los botones mientras
  // viajaba el envío, hasta 15 s con mala señal, y los toques se perdían.)
  // OJO: los hooks van aquí arriba, antes de los «return» de carga.
  const ultimoToque = useRef<{ clave: string; t: number } | null>(null);
  const { username, role } = useAuth();
  const [numerosAbierto, setNumerosAbierto] = useState(false);
  const seccionNumeros = useRef<HTMLDivElement | null>(null);
  const [borrandoId, setBorrandoId] = useState<number | null>(null);
  const claveMinuto = `mhc_minuto_${partidoId}`;
  const [minuto, setMinutoEstado] = useState(() => {
    try {
      return sessionStorage.getItem(claveMinuto) ?? "";
    } catch {
      return "";
    }
  });
  const setMinuto: typeof setMinutoEstado = (valor) =>
    setMinutoEstado((anterior) => {
      const nuevo = typeof valor === "function" ? valor(anterior) : valor;
      try {
        sessionStorage.setItem(claveMinuto, nuevo);
      } catch {
        /* sin almacenamiento: solo en memoria */
      }
      return nuevo;
    });
  const [observaciones, setObservaciones] = useState("");
  const [planilleroNombre, setPlanilleroNombre] = useState("");
  const [arbitro1, setArbitro1] = useState("");
  const [arbitro2, setArbitro2] = useState("");
  const [mvpId, setMvpId] = useState("");
  // Precaución antes de editar un acta ya cerrada (reabierta para corregir):
  // hay que aceptarla una vez por partido en esta sesión del navegador.
  const claveAviso = `acta-reabierta-aviso-${partidoId}`;
  const [avisoAceptado, setAvisoAceptado] = useState(() => {
    try {
      return sessionStorage.getItem(claveAviso) === "1";
    } catch {
      return false;
    }
  });
  const aceptarAviso = () => {
    try {
      sessionStorage.setItem(claveAviso, "1");
    } catch {
      /* sin almacenamiento: vale para esta pantalla */
    }
    setAvisoAceptado(true);
  };
  // Serie de 7 m (fase final con empate). Si el acta se reabrió, ya la trae.
  const [g7mLocal, setG7mLocal] = useState("");
  const [g7mVisitante, setG7mVisitante] = useState("");
  const g7mGuardado = partido?.goles_7m_local;
  const g7mGuardadoV = partido?.goles_7m_visitante;
  useEffect(() => {
    if (g7mGuardado != null) setG7mLocal((a) => a || String(g7mGuardado));
    if (g7mGuardadoV != null) setG7mVisitante((a) => a || String(g7mGuardadoV));
  }, [g7mGuardado, g7mGuardadoV]);
  // Si el acta se reabrió, ya trae el MVP que se eligió al cerrarla.
  const mvpGuardado = partido?.mvp?.jugador_id;
  useEffect(() => {
    if (mvpGuardado) setMvpId((actual) => actual || String(mvpGuardado));
  }, [mvpGuardado]);
  const [toast, setToast] = useState<{ tone: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sancionPara, setSancionPara] = useState<Jugador | null>(null);
  const [cierreAbierto, setCierreAbierto] = useState(false);
  const [pendientes, setPendientes] = useState<Envio[]>(() => leerCola(partidoId));
  const [reintentando, setReintentando] = useState(false);

  const rutas = usePanelRutas();
  const { confirmar, dialogo } = useDialogo();
  const enLinea = useConexion();
  // Planillar con la pantalla apagándose sola es imposible.
  useWakeLock(true);

  // Ids provisionales (negativos) para los eventos que todavía no confirmó el
  // servidor: se muestran igual en la planilla y se reemplazan al confirmarse.
  const idProvisional = useRef(-1);

  // Contador de cambios hechos EN ESTE celular. Una relectura del acta que
  // salió antes de un cambio local trae datos viejos: si el contador se movió
  // mientras viajaba, la respuesta se descarta en vez de pisar lo recién hecho.
  const versionLocal = useRef(0);
  const cambioLocal = () => {
    versionLocal.current += 1;
  };

  useEffect(() => {
    if (inicial.data) {
      const pt = inicial.data.acta.partido;
      setPartido(pt);
      // Lo que quedó en la cola vuelve a la lista como pendiente: si el celular
      // se recargó (o se quedó sin batería) con goles sin enviar, el planillero
      // tiene que verlos, no descubrir el hueco al cerrar el acta.
      setEventos([
        ...inicial.data.acta.eventos,
        ...pendientesComoEventos(leerCola(pt.id), idProvisional),
      ]);
      setTiemposMuertos(inicial.data.acta.tiempos_muertos);
      if (pt.arbitros[0]) setArbitro1(pt.arbitros[0].nombre);
      if (pt.arbitros[1]) setArbitro2(pt.arbitros[1].nombre);
    }
  }, [inicial.data]);

  // Se espera a que el acta esté cargada: si la cola se vaciara antes, el
  // efecto de arriba pisaría con la respuesta del servidor (pedida ANTES del
  // envío) los eventos recién confirmados, y quedarían invisibles.
  const actaLista = Boolean(inicial.data);

  // Reintento de lo que quedó pendiente: al entrar, cuando vuelve la señal,
  // cuando una relectura del acta demuestra que hay red, y cada COLA_MS. El
  // servidor deduplica por client_event_id, así que insistir no puede
  // duplicar un gol, y procesarCola no deja dos pasadas a la vez.
  const vaciarColaRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!actaLista) return;
    let vivo = true;

    const vaciar = async () => {
      if (!vivo) return;
      if (leerCola(partidoId).every((e) => e.rechazado)) return;
      const restantes = await procesarCola(partidoId, (r) => {
        if (!vivo || !r.ok) return;
        cambioLocal();
        if (r.evento) {
          setEventos((prev) => confirmarEvento(prev, r.envio.id, r.evento!));
        }
        if (r.tiempoMuerto) {
          setTiemposMuertos((prev) => [
            ...prev.filter((t) => t.client_event_id !== r.envio.id),
            r.tiempoMuerto!,
          ]);
        }
      });
      if (vivo) setPendientes(restantes);
    };

    vaciarColaRef.current = vaciar;
    vaciar();
    const timer = window.setInterval(vaciar, COLA_MS);
    window.addEventListener("online", vaciar);
    return () => {
      vivo = false;
      vaciarColaRef.current = () => {};
      window.clearInterval(timer);
      window.removeEventListener("online", vaciar);
    };
  }, [partidoId, actaLista]);

  // Sincronización con el otro planillero de la mesa: el acta se relee cada
  // SYNC_MS (solo con la pantalla a la vista). Antes cada celular veía únicamente
  // lo que había anotado él, así que los dos marcadores no coincidían.
  //
  // Si mientras viajaba la respuesta se anotó algo en este celular, se
  // descarta (traería datos viejos) y se vuelve a pedir enseguida. Antes se
  // esperaba a la vuelta siguiente: con los dos planilleros anotando seguido se
  // encadenaban descartes y el otro celular tardaba hasta 45 s en enterarse.
  const reintentoSync = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (reintentoSync.current !== null) window.clearTimeout(reintentoSync.current);
    },
    [],
  );
  const sincronizar = async () => {
    if (!actaLista) return;
    const version = versionLocal.current;
    try {
      const acta = await partidosApi.acta(partidoId);
      if (version !== versionLocal.current) {
        if (reintentoSync.current === null) {
          reintentoSync.current = window.setTimeout(() => {
            reintentoSync.current = null;
            if (document.visibilityState === "visible") sincronizar();
          }, REINTENTO_DESCARTE_MS);
        }
        return;
      }
      setEventos((prev) => fusionarConServidor(acta.eventos, prev));
      setTiemposMuertos((prev) => fusionarConServidor(acta.tiempos_muertos, prev));
      setPartido(acta.partido);
      // Si el acta llegó, hay red: lo que esté en cola sale ya, sin esperar
      // la próxima vuelta del reintento.
      vaciarColaRef.current();
    } catch {
      /* sin señal: la planilla sigue con lo que tiene */
    }
  };
  useAutoRefresco(sincronizar, { intervalo: SYNC_MS, activo: actaLista });

  // Estado disciplinario por jugador (derivado de los eventos).
  const estadoPorJugador = useMemo(() => {
    const m = new Map<number, EstadoJugador>();
    for (const e of eventos) {
      if (e.jugador_id == null) continue;
      const s =
        m.get(e.jugador_id) ??
        { goles: 0, amonestado: false, exclusiones: 0, descalificado: false };
      if (e.tipo === "GOL") s.goles += 1;
      else if (e.tipo === "TARJETA_AMARILLA") s.amonestado = true;
      else if (e.tipo === "EXCLUSION_2MIN") s.exclusiones += 1;
      else if (e.tipo === "TARJETA_ROJA") s.descalificado = true;
      m.set(e.jugador_id, s);
    }
    return m;
  }, [eventos]);

  // Al arrancar el 2do tiempo (o al abrir la planilla ya en él), el minuto
  // salta al inicio de esa mitad. Si se quedaba en un minuto del 1er tiempo,
  // los goles se guardaban en el 1er tiempo y el descanso del acta salía mal.
  const minutoMinimo = partido?.minuto_minimo ?? 0;
  useEffect(() => {
    if (minutoMinimo <= 0) return;
    setMinuto((m) => (m.trim() === "" || Number(m) < minutoMinimo ? String(minutoMinimo) : m));
  }, [minutoMinimo]);

  // El error va primero: con la carga fallida `partido` queda en null, y con
  // el orden anterior la planilla mostraba el spinner para siempre (p. ej. un
  // 403 de un planillero que no está en la mesa de ese partido).
  if (inicial.error)
    return <ErrorState message={inicial.error} onRetry={inicial.reload} />;
  if (inicial.loading || !partido)
    return <LoadingState label="Cargando planilla…" />;

  const rosterLocal = inicial.data?.rosterLocal ?? [];
  const rosterVisitante = inicial.data?.rosterVisitante ?? [];
  const sinNumero = [...rosterLocal, ...rosterVisitante].filter((j) => j.numero_camiseta == null).length;
  const arbitros = inicial.data?.arbitros ?? [];
  // Solo los activos, más los que ya estén en este partido (aunque los hayan
  // desactivado después): así el acta no pierde a quien de verdad pitó.
  const asignados = new Set((partido?.arbitros ?? []).map((a) => a.id));
  const arbitrosOfrecidos = arbitros
    .filter((a) => a.activo !== false || asignados.has(a.id))
    .map((a) => a.nombre);
  const todosJugadores = [...rosterLocal, ...rosterVisitante];

  const flash = (tone: "ok" | "err", msg: string) => {
    setToast({ tone, msg });
    window.setTimeout(() => setToast(null), 2200);
  };

  // Tope que da el backend. Ya no es la duración del partido (los tiempos se
  // alargan o se recortan según el día): solo ataja un dedazo de tres cifras.
  const maxMinuto = partido.minuto_maximo;

  // Mesa asignada al partido (anotador + cronometrista). Cuando existe, el
  // backend firma el acta con esos dos nombres y no hay que escribir ninguno.
  const hayMesa = partido.planilleros.length > 0;
  // Acta reabierta sin mesa: firman los mismos que la cerraron la primera vez,
  // no quien la corrige (la corrección ya queda en las observaciones).
  const firmaAnterior =
    !hayMesa && partido.acta_reabierta ? partido.planillero_nombre?.trim() || null : null;

  // El marcador se cuenta desde los eventos, igual que lo hace el backend
  // (_recalcular_marcador). Así los goles que todavía están en la cola también
  // suman en pantalla, en vez de mostrar un marcador atrasado hasta que haya red.
  const marcador = {
    local: eventos.filter(
      (e) => e.tipo === "GOL" && e.equipo_id === partido.equipo_local_id,
    ).length,
    visitante: eventos.filter(
      (e) => e.tipo === "GOL" && e.equipo_id === partido.equipo_visitante_id,
    ).length,
  };

  /** Valida el campo y avisa en pantalla. La regla vive en lib/acta.ts. */
  const minutoValido = () => {
    const r = validarMinuto(minuto, {
      minMinuto: minutoMinimo,
      maxMinuto,
      etapa: partido.etapa,
    });
    if (!r.ok) {
      flash("err", r.error);
      return null;
    }
    return r.minuto;
  };

  const registrar = async (jugador: Jugador, tipo: TipoEvento) => {
    const n = minutoValido();
    if (n === null) return;
    const toque = `${jugador.id}|${tipo}`;
    const ahora = Date.now();
    if (ultimoToque.current && ultimoToque.current.clave === toque && ahora - ultimoToque.current.t < 700) return;
    ultimoToque.current = { clave: toque, t: ahora };

    // Mesa de 2: si el otro planillero ya anotó lo mismo (mismo jugador y tipo,
    // casi el mismo minuto), se pregunta antes de guardarlo dos veces.
    const yaAnotado = eventos.find(
      (e) =>
        e.id > 0 &&
        !e.eliminado &&
        e.jugador_id === jugador.id &&
        e.tipo === tipo &&
        Math.abs(e.minuto - n) <= 1 &&
        e.registrado_por &&
        e.registrado_por !== username,
    );
    if (yaAnotado) {
      const quienAnoto =
        partido.planilleros.find((m) => m.username === yaAnotado.registrado_por)?.nombre ?? "tu compañero de mesa";
      const seguir = await confirmar({
        titulo: `¿Ya lo anotó ${quienAnoto}?`,
        mensaje: `${quienAnoto} anotó ${etiqueta(tipo).toLowerCase()} de ${jugador.nombre} al minuto ${yaAnotado.minuto}. Anótalo solo si es otro distinto.`,
        confirmar: "Es otro, anotarlo",
      });
      if (!seguir) return;
    }

    const clave = nuevoId();
    const payload = {
      partido_id: partido.id,
      equipo_id: jugador.equipo_id,
      tipo,
      minuto: n,
      jugador_id: jugador.id,
      client_event_id: clave,
      // La mitad en que se tocó: si el envío queda en cola y llega ya en el
      // 2do tiempo, el backend lo deja en el 1ro. El minuto ya no sirve para
      // saberlo, porque la duración de cada tiempo varía.
      tiempo: partido.tiempo_actual ?? undefined,
    };

    // El evento se pinta de una, antes de saber si el servidor lo recibió: en
    // cancha no se puede esperar a la red para seguir planillando. Si el envío
    // falla queda marcado como pendiente, nunca se pierde.
    const provisional: Evento = {
      id: idProvisional.current--,
      partido_id: partido.id,
      jugador_id: jugador.id,
      equipo_id: jugador.equipo_id,
      tipo,
      minuto: n,
      tiempo: partido.tiempo_actual,
      orden_en_equipo: null,
      client_event_id: clave,
      created_at: null,
    };
    cambioLocal();
    setEventos((prev) => [...prev, provisional]);
    setSancionPara(null);

    // Primero queda guardado en el celular: si se recarga la página o el
    // navegador la cierra mientras viaja, no se pierde.
    const habiaPendientes = leerCola(partido.id).some((e) => !e.rechazado);
    encolar(partido.id, { id: clave, tipo: "EVENTO", payload });
    if (habiaPendientes) {
      // Hay cosas antes en la cola: va detrás, en orden, sin bloquear la pantalla.
      setPendientes(leerCola(partido.id));
      flash("ok", `${etiqueta(tipo)} · ${quien(jugador)} · se envía cuando haya señal`);
      vaciarColaRef.current();
      cambioLocal();
      return;
    }

    try {
      const res = await eventosApi.create(payload);
      quitarDeCola(partido.id, clave);
      setPartido(res.partido);
      setEventos((prev) => confirmarEvento(prev, clave, res.evento));
      if (res.descalificado) {
        // El backend agregó además la roja automática: la traemos para que la
        // planilla bloquee al jugador sin esperar a una recarga.
        recargarEventos();
      }
      const extra = res.descalificado ? " · Descalificado (3ª excl.)" : "";
      flash(
        "ok",
        `${etiqueta(tipo)} · ${quien(jugador)} · min ${n}${extra}`,
      );
    } catch (err) {
      if (esFalloTemporal(err)) {
        // Ya está en la cola: se reintenta solo.
        setPendientes(leerCola(partido.id));
        flash("ok", `${etiqueta(tipo)} · ${quien(jugador)} · sin señal, queda pendiente`);
      } else {
        // Lo rechazó una regla del acta (jugador descalificado, límite, etc.):
        // reintentarlo daría lo mismo, así que se deshace el pintado.
        setPendientes(quitarDeCola(partido.id, clave));
        setEventos((prev) => prev.filter((e) => e.client_event_id !== clave));
        flash("err", getErrorMessage(err));
      }
    } finally {
      cambioLocal();
    }
  };

  /** Vuelve a leer los eventos del acta desde el servidor. */
  const recargarEventos = async () => {
    try {
      const acta = await partidosApi.acta(partido.id);
      // Se conservan los pendientes locales: el servidor todavía no los tiene.
      setEventos((prev) => fusionarConServidor(acta.eventos, prev));
      setPartido(acta.partido);
    } catch {
      /* sin señal: la planilla sigue con lo que tiene */
    }
  };

  const enDescanso = partido.etapa === "DESCANSO";

  const onTapJugador = (jugador: Jugador) => {
    if (enDescanso) {
      flash("err", "En descanso: inicia el 2do tiempo para continuar");
      return;
    }
    const estado = estadoPorJugador.get(jugador.id);
    if (estado?.descalificado) {
      flash("err", `${quien(jugador)} está descalificado`);
      return;
    }
    if (modo === "GOL") registrar(jugador, "GOL");
    else setSancionPara(jugador);
  };

  const finalizarPrimerTiempo = async () => {
    if (busy) return;
    if (
      !(await confirmar({
        titulo: "Finalizar el 1er tiempo",
        mensaje:
          "Se congela el marcador de esta mitad y el registro queda pausado hasta que inicies el 2do tiempo.",
        confirmar: "Finalizar 1er tiempo",
        tono: "secondary",
      }))
    )
      return;
    setBusy(true);
    try {
      const p = await partidosApi.finPrimerTiempo(partido.id);
      cambioLocal();
      setPartido(p);
      flash(
        "ok",
        `Primer tiempo finalizado: Local ${p.goles_local ?? 0} - ${p.goles_visitante ?? 0} Visitante`,
      );
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const iniciarSegundoTiempo = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const p = await partidosApi.iniciarSegundoTiempo(partido.id);
      cambioLocal();
      setPartido(p);
      flash("ok", "Segundo tiempo iniciado");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const quitarTiempoMuerto = async (tm: TiempoMuerto) => {
    if (busy) return;
    // Uno que todavía no llegó al servidor se quita desde la franja de envíos.
    if (tm.id < 0) return flash("err", "Ese tiempo muerto aún no se envía: quítalo desde los pendientes");
    if (
      !(await confirmar({
        titulo: "Quitar tiempo muerto",
        mensaje: `Se quita el tiempo muerto #${tm.numero} (minuto ${tm.minuto}). Los demás de ese equipo se renumeran.`,
        confirmar: "Quitar",
        tono: "danger",
      }))
    )
      return;
    cambioLocal();
    setBusy(true);
    try {
      await tiemposMuertosApi.remove(tm.id);
      setTiemposMuertos((prev) => {
        const resto = prev.filter((t) => t.id !== tm.id);
        let n = 0;
        return resto.map((t) => (t.equipo_id === tm.equipo_id ? { ...t, numero: ++n } : t));
      });
      flash("ok", "Tiempo muerto quitado");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const pedirTiempoMuerto = async (equipoId: number) => {
    const n = minutoValido();
    if (n === null || busy) return;

    const clave = nuevoId();
    const payload = {
      partido_id: partido.id,
      equipo_id: equipoId,
      minuto: n,
      client_event_id: clave,
    };
    cambioLocal();
    setBusy(true);
    try {
      const tm = await tiemposMuertosApi.create(payload);
      setTiemposMuertos((prev) => [...prev, tm]);
      flash("ok", `Tiempo muerto #${tm.numero}`);
    } catch (err) {
      if (esFalloTemporal(err)) {
        setPendientes(
          encolar(partido.id, { id: clave, tipo: "TIEMPO_MUERTO", payload }),
        );
        // Se cuenta ya como usado para que no se pidan cuatro sin darse cuenta.
        setTiemposMuertos((prev) => [
          ...prev,
          {
            id: idProvisional.current--,
            partido_id: partido.id,
            equipo_id: equipoId,
            numero: prev.filter((t) => t.equipo_id === equipoId).length + 1,
            minuto: n,
            client_event_id: clave,
            created_at: null,
          },
        ]);
        flash("ok", "Tiempo muerto sin señal: queda pendiente");
      } else {
        flash("err", getErrorMessage(err));
      }
    } finally {
      cambioLocal();
      setBusy(false);
    }
  };

  /** Descarta un evento que todavía no llegó al servidor (id provisional). */
  const descartarPendiente = (evento: Evento) => {
    cambioLocal();
    if (evento.client_event_id) {
      setPendientes(quitarDeCola(partido.id, evento.client_event_id));
    }
    setEventos((prev) => prev.filter((e) => e.id !== evento.id));
    flash("ok", "Registro pendiente descartado");
  };

  const eliminarEvento = async (id: number) => {
    if (borrandoId !== null) return; // doble toque: ya se está borrando uno
    const evento = eventos.find((e) => e.id === id);
    if (evento && evento.id < 0) return descartarPendiente(evento);
    // Un roce al hacer scroll borraba un gol (también del otro planillero), sin vuelta atrás.
    const jugador = todosJugadores.find((j) => j.id === evento?.jugador_id);
    const ok = await confirmar({
      titulo: "¿Eliminar este evento?",
      mensaje: evento
        ? `${TIPO_EVENTO_LABEL[evento.tipo]}${jugador ? ` de ${jugador.nombre}` : ""} al minuto ${evento.minuto}. Se borra también en el celular del otro planillero.`
        : undefined,
      confirmar: "Sí, eliminar",
      tono: "danger",
    });
    if (!ok) return;

    setBorrandoId(id);
    cambioLocal();
    try {
      const res = await eventosApi.remove(id);
      setPartido(res.partido);
      cambioLocal();
      setEventos((prev) => prev.filter((e) => e.id !== id && e.id !== res.deleted_tambien));
      flash("ok", res.deleted_tambien ? "Se eliminó la exclusión y su descalificación" : "Evento eliminado");
    } catch (err) {
      flash("err", getErrorMessage(err));
    }
    finally {
      setBorrandoId(null);
    }
  };

  const deshacer = async () => {
    if (eventos.length === 0 || busy) return;

    // Si lo último que se registró todavía no salió del celular, se descarta
    // acá: pedirle al servidor que borre "el último evento" borraría el de
    // alguien más (el otro planillero de la mesa, o un evento anterior).
    const ultimo = eventos[eventos.length - 1];
    if (ultimo.id < 0) return descartarPendiente(ultimo);

    cambioLocal();
    setBusy(true);
    try {
      const res = await eventosApi.deshacer(partido.id);
      setPartido(res.partido);
      setEventos((prev) => prev.filter((e) => e.id !== res.deleted && e.id !== res.deleted_tambien));
      flash("ok", res.deleted_tambien ? "Se deshizo la exclusión y su descalificación" : "Se deshizo el último evento");
    } catch (err) {
      flash("err", getErrorMessage(err));
    } finally {
      cambioLocal();
      setBusy(false);
    }
  };

  const reintentarPendientes = async () => {
    if (reintentando) return;
    setReintentando(true);
    try {
      const restantes = await procesarCola(partido.id, (r) => {
        if (!r.ok) return;
        cambioLocal();
        if (r.evento) setEventos((prev) => confirmarEvento(prev, r.envio.id, r.evento!));
        if (r.tiempoMuerto) {
          setTiemposMuertos((prev) => [
            ...prev.filter((t) => t.client_event_id !== r.envio.id),
            r.tiempoMuerto!,
          ]);
        }
      });
      setPendientes(restantes);
      flash(
        restantes.length === 0 ? "ok" : "err",
        restantes.length === 0
          ? "Todo enviado"
          : `Quedan ${restantes.length} sin enviar`,
      );
    } finally {
      setReintentando(false);
    }
  };

  const descartarEnvio = (envio: Envio) => {
    cambioLocal();
    setPendientes(quitarDeCola(partido.id, envio.id));
    setEventos((prev) => prev.filter((e) => e.client_event_id !== envio.id));
    setTiemposMuertos((prev) =>
      prev.filter((t) => t.client_event_id !== envio.id),
    );
  };

  // Los árbitros se escriben: si a la mesa no le pasaron la lista, igual
  // tiene que poder cerrar el acta. El backend reutiliza el que ya exista con
  // ese nombre (sin importar tildes ni mayúsculas) o lo crea.
  const nombresArbitros = [arbitro1, arbitro2].map((n) => n.trim().replace(/\s+/g, " "));
  const arbitrosSinGuardar =
    nombresArbitros.some(Boolean) &&
    nombresArbitros.join("|").toLowerCase() !==
      partido.arbitros.map((a) => a.nombre).join("|").toLowerCase();

  const guardarArbitros = async (): Promise<boolean> => {
    const [a, b] = nombresArbitros;
    if (a.length < 3 || b.length < 3) {
      flash("err", "Escribe el nombre de los 2 árbitros");
      return false;
    }
    if (a.toLowerCase() === b.toLowerCase()) {
      flash("err", "Los 2 árbitros deben ser distintos");
      return false;
    }
    setBusy(true);
    try {
      const p = await arbitrosApi.asignarPorNombre(partido.id, [a, b]);
      cambioLocal();
      setPartido(p);
      flash("ok", "Árbitros guardados");
      return true;
    } catch (err) {
      flash("err", getErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Opciones del MVP: los dos planteles, con los goles de cada uno en este
  // partido para que la mesa no tenga que hacer memoria.
  const golesPorJugador = new Map<number, number>();
  for (const e of eventos)
    if (e.tipo === "GOL" && e.jugador_id)
      golesPorJugador.set(e.jugador_id, (golesPorJugador.get(e.jugador_id) ?? 0) + 1);
  const opcionesMvp = (roster: Jugador[]) =>
    [...roster].sort(
      (a, b) =>
        (golesPorJugador.get(b.id) ?? 0) - (golesPorJugador.get(a.id) ?? 0) ||
        (a.numero_camiseta ?? 999) - (b.numero_camiseta ?? 999),
    );
  const nombreMvp =
    [...rosterLocal, ...rosterVisitante].find((j) => String(j.id) === mvpId)?.nombre ?? "";

  // Reglamento, punto 9: en la fase final un empate se define con prórroga
  // y, si sigue igual, con lanzamientos de 7 m que se anotan al cerrar.
  const esEliminacion = !esFaseDeGrupos(partido.fase);
  const pide7m = esEliminacion && marcador.local === marcador.visitante;
  const entero7m = (v: string) => (/^\d{1,2}$/.test(v.trim()) ? Number(v) : null);
  const n7mLocal = entero7m(g7mLocal);
  const n7mVisitante = entero7m(g7mVisitante);
  const ganador7m =
    n7mLocal !== null && n7mVisitante !== null && n7mLocal !== n7mVisitante
      ? n7mLocal > n7mVisitante
        ? partido.equipo_local?.nombre ?? "Local"
        : partido.equipo_visitante?.nombre ?? "Visitante"
      : null;

  const finalizar = async () => {
    // Cerrar el acta con registros sin enviar publicaría un marcador que no es
    // el del partido. Se bloquea hasta vaciar la cola (o descartarla a mano).
    if (pendientes.length > 0)
      return flash(
        "err",
        `Hay ${pendientes.length} registro(s) sin enviar: reintenta antes de cerrar`,
      );
    if (!hayMesa && !firmaAnterior && !planilleroNombre.trim())
      return flash("err", "Escribe el nombre del planillero");
    // Si escribió los árbitros y no tocó «Guardar», se guardan aquí.
    if (arbitrosSinGuardar && !(await guardarArbitros())) return;
    if (!arbitrosSinGuardar && partido.arbitros.length !== 2)
      return flash("err", "Escribe los 2 árbitros");
    if (!mvpId) return flash("err", "Elige el MVP del partido");
    if (pide7m && (n7mLocal === null || n7mVisitante === null))
      return flash("err", "Empate: anota los lanzamientos de 7 m de cada equipo");
    if (pide7m && n7mLocal === n7mVisitante)
      return flash("err", "Los 7 m no pueden quedar empatados");
    if (
      !(await confirmar({
        titulo: "Finalizar el partido",
        mensaje: (
          <>
            Se publica el marcador{" "}
            <strong>
              {marcador.local} – {marcador.visitante}
            </strong>
            {pide7m && (
              <>
                {" "}
                (<strong>{ganador7m}</strong> gana {Math.max(n7mLocal!, n7mVisitante!)}–
                {Math.min(n7mLocal!, n7mVisitante!)} en 7 m)
              </>
            )}{" "}
            y las estadísticas quedan visibles al público, con{" "}
            <strong>{nombreMvp}</strong> como MVP. Después solo el
            administrador o Estadísticas pueden reabrir el acta.
          </>
        ),
        confirmar: "Finalizar y publicar",
        tono: "secondary",
      }))
    )
      return;
    setBusy(true);
    try {
      await partidosApi.finalizar(
        partido.id,
        hayMesa ? undefined : firmaAnterior ?? planilleroNombre.trim(),
        observaciones.trim() || undefined,
        Number(mvpId),
        pide7m ? { local: n7mLocal!, visitante: n7mVisitante! } : undefined,
      );
      onVolver();
    } catch (err) {
      flash("err", getErrorMessage(err));
      setBusy(false);
    }
  };

  // Reglamento, punto 7: en grupos, 1 por equipo en cada tiempo (2 en total).
  const tmMax = esFaseDeGrupos(partido.fase) ? 2 : 3;
  const tmUsados = (equipoId: number) =>
    tiemposMuertos.filter((t) => t.equipo_id === equipoId).length;

  const corrigiendo = partido.estado === "EN_CURSO" && Boolean(partido.acta_reabierta);
  if (corrigiendo && !avisoAceptado) {
    return (
      <AvisoCorreccion
        partido={partido}
        onAceptar={aceptarAviso}
        onVolver={onVolver}
        textoVolver={role === "ESTADISTICAS" ? "Volver a verificación" : "Volver"}
      />
    );
  }

  return (
    // 1' o 2' en las marcas de exclusión, según la fase (reglamento, punto 16).
    <MinutosExclusionContext.Provider value={minutosExclusion(partido.fase)}>
    <div className="space-y-4 pb-6">
      <button
        onClick={async () => {
          // Lo pendiente se sigue enviando desde «Tu mesa», pero conviene que el
          // planillero lo sepa antes de salir (y no cierre el partido en el otro celular).
          const sinEnviar = leerCola(partido.id).filter((e) => !e.rechazado).length;
          if (
            sinEnviar > 0 &&
            !(await confirmar({
              titulo: "Hay eventos sin enviar",
              mensaje: `${sinEnviar === 1 ? "Queda 1 evento" : `Quedan ${sinEnviar} eventos`} de este partido sin llegar al servidor. Se siguen enviando solos desde «Tu mesa» cuando haya señal, pero no cierres el partido hasta que lleguen.`,
              confirmar: "Salir igual",
            }))
          )
            return;
          onVolver();
        }}
        className="text-sm font-semibold text-gold-dark hover:underline"
      >
        {role === "ESTADISTICAS" ? "← Volver a verificación" : "← Cambiar de partido"}
      </button>

      {corrigiendo && (
        <div role="note" className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-bold">Estás corrigiendo un acta oficial</p>
          <p className="mt-0.5 text-red-800">
            Cambia solo lo que no coincide con la planilla física. Al terminar,
            finaliza el partido otra vez en «Cierre del acta» para que vuelva a publicarse.
          </p>
        </div>
      )}

      <EstadoEnvios
        pendientes={pendientes}
        enLinea={enLinea}
        reintentando={reintentando}
        onReintentar={reintentarPendientes}
        onDescartar={descartarEnvio}
      />

      {/* Marcador */}
      {/* Marcador sobre fondo BLANCO con texto oscuro.
          Ojo: Card fija `bg-white` y concatena className sin tailwind-merge, así
          que un `bg-navy` acá NO se aplica (en el CSS `.bg-white` va después y
          gana). Por eso el texto va oscuro: es el fondo real del contenedor. */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col items-center">
          {/* Fila de badges — centrada */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {corrigiendo ? (
              // Un acta reabierta no se está jugando: no es «en vivo».
              <span className="inline-flex items-center rounded-full bg-gold px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-navy">
                Corrigiendo acta
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                En vivo
              </span>
            )}
            {partido.tiempo_actual && (
              <span className="rounded-full bg-slate-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                {TIEMPO_LABEL[partido.tiempo_actual]}
              </span>
            )}
          </div>

          {/* Fila marcador — columnas laterales iguales (1fr) para que el
              score quede exactamente en el centro sin importar los nombres. */}
          <div className="mt-3 grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
            <span className="truncate text-right text-sm font-bold leading-tight text-gray-800 sm:text-lg">
              {partido.equipo_local?.nombre ?? "Local"}
            </span>
            <span className="whitespace-nowrap text-center text-5xl font-extrabold leading-none tracking-tight text-gray-900 tabular-nums sm:text-6xl">
              {marcador.local}
              <span className="mx-1.5 text-gray-500 sm:mx-2">:</span>
              {marcador.visitante}
            </span>
            <span className="truncate text-left text-sm font-bold leading-tight text-gray-800 sm:text-lg">
              {partido.equipo_visitante?.nombre ?? "Visitante"}
            </span>
          </div>
        </div>
      </Card>

      {/* Jugadores sin número: la mesa los puede completar aquí mismo. */}
      {sinNumero > 0 && !numerosAbierto && (
        <button
          type="button"
          onClick={() => {
            setNumerosAbierto(true);
            setTimeout(() => seccionNumeros.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
          }}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
        >
          <span>
            {sinNumero === 1 ? "1 jugador sin número de camiseta." : `${sinNumero} jugadores sin número de camiseta.`}
          </span>
          <span className="shrink-0 font-semibold underline">Ponerlos</span>
        </button>
      )}

      {/* Etapa del partido: 1er tiempo / Descanso / 2do tiempo */}
      <div className="rounded-xl border border-navy/10 bg-white p-3 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-navy/50">
              Etapa
            </p>
            <p className="heading text-xl text-navy">
              {ETAPA_LABEL[partido.etapa] ?? partido.etapa}
            </p>
          </div>
          {partido.etapa === "PRIMER_TIEMPO" && (
            <Button
              variant="secondary"
              onClick={finalizarPrimerTiempo}
              disabled={busy}
            >
              Finalizar 1er tiempo
            </Button>
          )}
          {partido.etapa === "DESCANSO" && (
            <Button
              variant="success"
              onClick={iniciarSegundoTiempo}
              disabled={busy}
            >
              Iniciar 2do tiempo
            </Button>
          )}
          {partido.etapa === "SEGUNDO_TIEMPO" && (
            <span className="text-xs text-navy/50">
              Finaliza el partido en “Cierre del acta”
            </span>
          )}
        </div>
        {enDescanso && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
            En descanso: el registro está pausado. Inicia el 2do tiempo para
            continuar.
          </p>
        )}
      </div>

      {/* Barra de control: modo + minuto global + deshacer (siempre visible) */}
      {/* Se pega justo debajo de la cabecera del panel en el que esté. Con el
          `top-16` fijo de antes, en el panel admin —cuya cabecera son dos
          filas— el selector Gol/Sanción quedaba cortado por detrás. */}
      <div
        className="sticky z-20 space-y-3 rounded-xl bg-cream/95 p-2 shadow-card backdrop-blur"
        style={{ top: "var(--alto-cabecera, 4rem)" }}
      >
        <ActionModeToggle modo={modo} onChange={setModo} />
        {/* Centrado real del bloque de minuto: en desktop hay un espaciador
            izquierdo del MISMO ancho que Deshacer, así la columna central
            coincide con el centro del contenedor (con flex-1 el minuto se
            centraba en el espacio sobrante y quedaba corrido a la izquierda).
            En móvil no caben las tres columnas, así que Deshacer baja a una
            segunda fila y el minuto ocupa el ancho completo. */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[6rem_1fr_6rem] sm:items-stretch">
          <div className="hidden sm:block" aria-hidden="true" />
          <MinuteInputCompact
            value={minuto}
            onChange={setMinuto}
            min={minutoMinimo}
            max={maxMinuto}
          />
          <button
            onClick={deshacer}
            disabled={busy || eventos.length === 0}
            className="flex min-h-[48px] w-full shrink-0 flex-row items-center justify-center gap-2 rounded-xl border-2 border-navy/20 font-semibold text-navy transition-colors hover:bg-navy/5 active:scale-[0.98] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy sm:w-24 sm:flex-col sm:gap-0"
            aria-label="Deshacer último evento"
            title="Elimina el ÚLTIMO evento que registraste TÚ (no toca lo que anotó el otro planillero). Úsalo apenas notes el error."
          >
            <span className="text-xl leading-none">↶</span>
            <span className="text-xs">Deshacer</span>
          </button>
        </div>
        <p className="text-center text-xs font-medium text-navy/60">
          {modo === "GOL"
            ? "Toca un jugador para registrar su gol"
            : "Toca un jugador para elegir la sanción"}
          {" · "}
          <span className="text-navy/80">se usará el minuto {minuto || minutoMinimo}</span>
          {modo === "SANCION" && (
            <>
              {" · "}
              <span
                className="text-navy/50"
                title="A la 3ª exclusión de 2 min el sistema genera la descalificación automáticamente."
              >
                3ª exclusión = roja automática ⓘ
              </span>
            </>
          )}
          {" · "}
          <Link
            to={rutas.guia}
            className="font-semibold text-gold-dark hover:underline"
          >
            Ver guía
          </Link>
        </p>
      </div>

      {/* Dos columnas de jugadores */}
      <div
        className={`grid grid-cols-2 gap-2 transition-opacity ${
          enDescanso ? "opacity-50" : ""
        }`}
      >
        <TeamPlayerColumn
          titulo={partido.equipo_local?.nombre ?? "Local"}
          color={partido.equipo_local?.color}
          jugadores={rosterLocal}
          modo={modo}
          estado={estadoPorJugador}
          onTap={onTapJugador}
          tmUsados={tmUsados(partido.equipo_local_id)}
          tmMax={tmMax}
          tms={tiemposMuertos.filter((t) => t.equipo_id === partido.equipo_local_id)}
          onQuitarTm={quitarTiempoMuerto}
          onTiempoMuerto={() => pedirTiempoMuerto(partido.equipo_local_id)}
          busy={busy}
        />
        <TeamPlayerColumn
          titulo={partido.equipo_visitante?.nombre ?? "Visitante"}
          color={partido.equipo_visitante?.color}
          jugadores={rosterVisitante}
          modo={modo}
          estado={estadoPorJugador}
          onTap={onTapJugador}
          tmUsados={tmUsados(partido.equipo_visitante_id)}
          tmMax={tmMax}
          tms={tiemposMuertos.filter((t) => t.equipo_id === partido.equipo_visitante_id)}
          onQuitarTm={quitarTiempoMuerto}
          onTiempoMuerto={() => pedirTiempoMuerto(partido.equipo_visitante_id)}
          busy={busy}
        />
      </div>

      {/* Timeline */}
      <div>
        <h3 className="heading mb-2 text-lg text-navy">Minuto a minuto</h3>
        <EventTimeline
          eventos={eventos}
          // En la planilla lo que se revisa y se corrige es lo recién
          // registrado: al minuto 50 quedaba al fondo de 60 filas.
          orden="reciente-primero"
          jugadores={todosJugadores}
          equipos={[partido.equipo_local, partido.equipo_visitante].filter(
            (e): e is NonNullable<typeof e> => Boolean(e),
          )}
          onDelete={eliminarEvento}
          deletingId={borrandoId}
        />
      </div>

      {/* Números de camiseta (la mesa los pone o corrige), colapsable */}
      {/* scroll-margin: que al saltar aquí no quede tapado por la barra fija de la planilla. */}
      <div ref={seccionNumeros} style={{ scrollMarginTop: "calc(var(--alto-cabecera, 4rem) + 20rem)" }}>
        <Card className="p-4">
          <button
            onClick={() => setNumerosAbierto((v) => !v)}
            className="flex w-full items-center justify-between text-left"
            aria-expanded={numerosAbierto}
          >
            <span className="heading text-lg text-navy">Números de camiseta</span>
            <span className="text-navy/50">{numerosAbierto ? "▲" : "▼"}</span>
          </button>
          {numerosAbierto && (
            <NumerosMesa
              partidoId={partido.id}
              equipos={[
                { nombre: partido.equipo_local?.nombre ?? "Local", jugadores: rosterLocal },
                { nombre: partido.equipo_visitante?.nombre ?? "Visitante", jugadores: rosterVisitante },
              ]}
              onGuardado={() => inicial.refrescar()}
            />
          )}
        </Card>
      </div>

      {/* Cierre del acta (árbitros + finalizar), colapsable */}
      <Card className="p-4">
        <button
          onClick={() => setCierreAbierto((v) => !v)}
          className="flex w-full items-center justify-between text-left"
          aria-expanded={cierreAbierto}
        >
          <span className="heading text-lg text-navy">Cierre del acta</span>
          <span className="text-navy/50">{cierreAbierto ? "▲" : "▼"}</span>
        </button>
        {cierreAbierto && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Árbitro 1"
                value={arbitro1}
                onChange={(e) => setArbitro1(e.target.value)}
                placeholder="Nombre y apellido"
                list="arbitros-sugeridos"
                autoComplete="off"
                maxLength={150}
              />
              <Input
                label="Árbitro 2"
                value={arbitro2}
                onChange={(e) => setArbitro2(e.target.value)}
                placeholder="Nombre y apellido"
                list="arbitros-sugeridos"
                autoComplete="off"
                maxLength={150}
              />
              <datalist id="arbitros-sugeridos">
                {arbitrosOfrecidos.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <p className="text-xs text-navy/60">
              Escríbelos tal como se llaman. Si ya están en la lista, aparecen como sugerencia.
            </p>
            <Button variant="outline" size="sm" onClick={() => void guardarArbitros()} disabled={busy}>
              Guardar árbitros
              {partido.arbitros.length === 2 && !arbitrosSinGuardar ? " ✓" : ""}
            </Button>
            {hayMesa ? (
              <div className="rounded-xl border border-navy/10 bg-white p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-navy/50">
                  Mesa que firma el acta
                </p>
                <ul className="mt-1.5 space-y-1">
                  {partido.planilleros.map((m) => (
                    <li
                      key={m.planillero_id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="font-semibold text-navy">{m.nombre}</span>
                      <span className="shrink-0 rounded-full bg-navy/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-navy/70">
                        {ROL_MESA_LABEL[m.rol]}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : firmaAnterior ? (
              <div className="rounded-xl border border-navy/10 bg-white p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-navy/50">
                  Firman el acta (quienes la cerraron)
                </p>
                <p className="mt-1.5 text-sm font-semibold text-navy">{firmaAnterior}</p>
              </div>
            ) : (
              <Input
                label="Nombre del planillero *"
                maxLength={150}
                value={planilleroNombre}
                onChange={(e) => setPlanilleroNombre(e.target.value)}
                placeholder="Quién diligencia el acta"
              />
            )}
            <div className="rounded-xl border-2 border-gold/60 bg-gradient-to-br from-gold/10 to-white p-3">
              <label htmlFor="mvp-partido" className="flex items-center gap-2 text-sm font-semibold text-navy">
                <span aria-hidden="true">★</span> MVP del partido *
              </label>
              <p className="mt-0.5 text-xs text-navy/60">
                El jugador más valioso. Sale destacado en la página del partido.
              </p>
              <select
                id="mvp-partido"
                value={mvpId}
                onChange={(e) => setMvpId(e.target.value)}
                className="mt-2 min-h-[48px] w-full rounded-lg border border-navy/20 bg-white px-3 text-base text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                <option value="">Elige un jugador…</option>
                {[
                  { nombre: partido.equipo_local?.nombre ?? "Local", roster: rosterLocal },
                  { nombre: partido.equipo_visitante?.nombre ?? "Visitante", roster: rosterVisitante },
                ].map((g) => (
                  <optgroup key={g.nombre} label={g.nombre}>
                    {opcionesMvp(g.roster).map((j) => {
                      const goles = golesPorJugador.get(j.id) ?? 0;
                      return (
                        <option key={j.id} value={j.id}>
                          #{camiseta(j.numero_camiseta)} {j.nombre}
                          {goles ? ` · ${goles} ${goles === 1 ? "gol" : "goles"}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>
            {esEliminacion && (
              <div className="rounded-xl border border-navy/15 bg-navy/[0.03] p-3 text-sm text-navy/80">
                <p className="font-semibold text-navy">Si termina empatado</p>
                <p className="mt-1 text-xs leading-relaxed text-navy/70">
                  Se juega una <strong>prórroga de 5 minutos</strong>: sigan anotando en el
                  2º tiempo con los minutos que corren (si cada tiempo es de 25, la
                  prórroga va del 51 al 55). Si sigue empatado, se cobran{" "}
                  <strong>lanzamientos de 7 m</strong> y aquí abajo anotas cuántos
                  convirtió cada equipo.
                </p>
                {pide7m && (
                  <fieldset className="mt-3">
                    <legend className="text-sm font-semibold text-navy">
                      Lanzamientos de 7 m convertidos *
                    </legend>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Input
                        label={partido.equipo_local?.nombre ?? "Local"}
                        inputMode="numeric"
                        maxLength={2}
                        value={g7mLocal}
                        onChange={(e) => setG7mLocal(e.target.value.replace(/\D/g, ""))}
                      />
                      <Input
                        label={partido.equipo_visitante?.nombre ?? "Visitante"}
                        inputMode="numeric"
                        maxLength={2}
                        value={g7mVisitante}
                        onChange={(e) => setG7mVisitante(e.target.value.replace(/\D/g, ""))}
                      />
                    </div>
                    <p className="mt-1 text-xs text-navy/60">
                      {ganador7m
                        ? `Gana ${ganador7m}. No se anotan como goles de jugador.`
                        : "No pueden quedar iguales. No se anotan como goles de jugador."}
                    </p>
                  </fieldset>
                )}
              </div>
            )}
            <Input
              label="Observaciones (opcional)"
              maxLength={1000}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
            />
            <Button variant="secondary" fullWidth onClick={finalizar} disabled={busy}>
              Finalizar y publicar marcador
            </Button>
          </div>
        )}
      </Card>

      {/* Menú rápido de sanción */}
      {sancionPara && (
        <QuickSanctionMenu
          jugador={sancionPara}
          minuto={minuto || String(minutoMinimo)}
          onElegir={(tipo) => registrar(sancionPara, tipo)}
          onCerrar={() => setSancionPara(null)}
          busy={busy}
        />
      )}

      {dialogo}

      {/* Feedback flotante */}
      {toast && <LiveEventFeedback tone={toast.tone} mensaje={toast.msg} />}
    </div>
    </MinutosExclusionContext.Provider>
  );
}

/** Convierte los envíos de la cola en eventos provisionales para la planilla. */
function pendientesComoEventos(
  cola: Envio[],
  idProvisional: { current: number },
): Evento[] {
  return cola
    .filter((e) => e.tipo === "EVENTO")
    .map((e) => {
      const p = e.payload as EventoInput;
      return {
        id: idProvisional.current--,
        partido_id: p.partido_id,
        jugador_id: p.jugador_id ?? null,
        equipo_id: p.equipo_id,
        tipo: p.tipo,
        minuto: p.minuto,
        tiempo: p.tiempo ?? null,
        orden_en_equipo: null,
        client_event_id: e.id,
        created_at: null,
      };
    });
}

function etiqueta(tipo: TipoEvento): string {
  return {
    GOL: "Gol",
    TARJETA_AMARILLA: "Amonestación",
    EXCLUSION_2MIN: "Exclusión",
    TARJETA_ROJA: "Descalificación",
  }[tipo];
}

/* ============ Componentes UI ============ */

/** Pantalla de precaución antes de editar un acta que ya estaba cerrada. */
function AvisoCorreccion({
  partido,
  onAceptar,
  onVolver,
  textoVolver,
}: {
  partido: Partido;
  onAceptar: () => void;
  onVolver: () => void;
  textoVolver: string;
}) {
  return (
    <div className="mx-auto max-w-lg py-4">
      <Card className="overflow-hidden">
        <div className="bg-red-600 px-5 py-4 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-white/80">Precaución</p>
          <h2 className="heading text-2xl leading-tight">Vas a editar un acta oficial</h2>
        </div>
        <div className="space-y-3 px-5 py-4 text-sm text-navy/80">
          <p translate="no" className="font-semibold text-navy">
            {partido.equipo_local?.nombre} {partido.goles_local ?? ""} – {partido.goles_visitante ?? ""}{" "}
            {partido.equipo_visitante?.nombre}
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Lo que cambies <strong>modifica el resultado, los goleadores y la tabla de posiciones</strong>{" "}
              apenas vuelvas a cerrar el acta.
            </li>
            <li>
              Corrige <strong>solo lo que no coincide con la planilla física</strong>. Tenla a la mano
              antes de tocar algo.
            </li>
            <li>
              Todo queda registrado: quién borró o agregó cada evento y a qué hora.
            </li>
            <li>
              Mientras no la finalices otra vez, <strong>el partido no se ve como terminado</strong> en la
              página pública. No la dejes a medias.
            </li>
          </ul>
        </div>
        <div className="flex flex-col gap-2 border-t border-navy/10 px-5 py-4 sm:flex-row-reverse">
          <Button variant="danger" onClick={onAceptar} className="sm:flex-1">
            Entendido, voy a corregir
          </Button>
          <Button variant="ghost" onClick={onVolver}>
            {textoVolver}
          </Button>
        </div>
      </Card>
    </div>
  );
}

/**
 * Estado de los envíos: sin conexión, pendientes por reintentar y rechazados.
 * Solo aparece cuando hay algo que contar, para no robarle espacio a la
 * planilla durante un partido normal.
 */
function EstadoEnvios({
  pendientes,
  enLinea,
  reintentando,
  onReintentar,
  onDescartar,
}: {
  pendientes: Envio[];
  enLinea: boolean;
  reintentando: boolean;
  onReintentar: () => void;
  onDescartar: (envio: Envio) => void;
}) {
  if (enLinea && pendientes.length === 0) return null;

  const rechazados = pendientes.filter((e) => e.rechazado);
  const enEspera = pendientes.length - rechazados.length;

  return (
    <div
      className="rounded-xl border border-amber-300 bg-amber-50 p-3"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-amber-900">
          {!enLinea && "Sin conexión. "}
          {pendientes.length === 0
            ? "Todo lo registrado ya está guardado."
            : `${pendientes.length} registro(s) sin enviar. Se guardan en el celular y se reintentan solos.`}
        </p>
        {enEspera > 0 && (
          <button
            onClick={onReintentar}
            disabled={reintentando}
            className="min-h-[36px] shrink-0 rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {reintentando ? "Enviando…" : "Reintentar"}
          </button>
        )}
      </div>

      {rechazados.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-amber-300 pt-2">
          {rechazados.map((e) => (
            <li
              key={e.id}
              className="flex items-center justify-between gap-2 text-xs text-amber-900"
            >
              <span className="min-w-0 flex-1">
                Rechazado por el servidor: {e.error ?? "sin detalle"}
              </span>
              <button
                onClick={() => onDescartar(e)}
                className="shrink-0 font-semibold underline"
              >
                Descartar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ActionModeToggle({
  modo,
  onChange,
}: {
  modo: Modo;
  onChange: (m: Modo) => void;
}) {
  const opciones: [Modo, string][] = [
    ["GOL", "Gol"],
    ["SANCION", "Sanción"],
  ];
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-navy/5 p-1" role="tablist">
      {opciones.map(([m, label]) => (
        <button
          key={m}
          role="tab"
          aria-selected={modo === m}
          onClick={() => onChange(m)}
          className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
            modo === m
              ? m === "GOL"
                ? "bg-gold text-navy shadow-sm"
                : "bg-navy text-cream shadow-sm"
              : "text-navy/70 hover:bg-navy/10"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function MinuteInputCompact({
  value,
  onChange,
  min,
  max,
}: {
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  // Ref sincronizado para que el long-press acumule sin closures obsoletos.
  const valueRef = useRef(value);
  valueRef.current = value;
  const timer = useRef<number | null>(null);

  const applyDelta = (delta: number) => {
    const next = String(clamp(Number(valueRef.current || min) + delta));
    valueRef.current = next;
    onChange(next);
  };
  const stop = () => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  };
  const holdProps = (delta: number) => ({
    onPointerDown: () => {
      applyDelta(delta);
      stop();
      timer.current = window.setInterval(() => applyDelta(delta), 130);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  });

  // Botones grandes: se tocan rápido y con el partido andando, y los de
  // 56 px se quedaban cortos (la mesa pedía más área para no equivocarse).
  const btn =
    "flex h-20 min-w-0 flex-1 max-w-[9rem] touch-manipulation items-center justify-center rounded-2xl bg-navy text-5xl font-bold text-cream select-none active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

  return (
    <div className="w-full rounded-xl border border-navy/10 bg-white p-2 text-center">
      <label
        htmlFor="minuto-registro"
        className="block w-full text-center text-xs font-semibold uppercase tracking-wide text-navy/70"
        title="Ajusta el minuto ANTES de tocar al jugador: es el que se guarda en el evento."
      >
        Minuto de registro
        <span className="ml-1 text-navy/40" aria-hidden="true">
          ⓘ
        </span>
      </label>
      <div className="mt-1 flex w-full items-center justify-center gap-3">
        <button
          type="button"
          {...holdProps(-1)}
          className={btn}
          aria-label="Restar minuto"
        >
          −
        </button>
        <input
          id="minuto-registro"
          type="number"
          min={min}
          max={max}
          value={value}
          // Mientras se escribe solo se acota el máximo: subir al mínimo cada
          // tecla convertía el «3» de «35» en el mínimo. El mínimo se aplica
          // al salir del campo (y la validación lo exige al registrar).
          onChange={(e) =>
            onChange(
              e.target.value === ""
                ? ""
                : String(Math.min(max, Math.max(0, Number(e.target.value)))),
            )
          }
          onBlur={() => {
            if (value !== "" && Number(value) < min) onChange(String(min));
          }}
          placeholder={String(min)}
          inputMode="numeric"
          className="h-20 w-20 shrink-0 rounded-2xl border-2 border-navy/20 text-center text-4xl font-bold text-navy outline-none focus:border-gold focus:ring-2 focus:ring-gold/30"
          aria-label="Minuto de registro"
        />
        <button
          type="button"
          {...holdProps(1)}
          className={btn}
          aria-label="Sumar minuto"
        >
          +
        </button>
      </div>
    </div>
  );
}

function TeamPlayerColumn({
  titulo,
  color,
  jugadores,
  modo,
  estado,
  onTap,
  tmUsados,
  tmMax,
  tms,
  onQuitarTm,
  onTiempoMuerto,
  busy,
}: {
  titulo: string;
  /** Color del equipo: es lo que distingue una columna de la otra. */
  color?: string | null;
  jugadores: Jugador[];
  modo: Modo;
  estado: Map<number, EstadoJugador>;
  onTap: (j: Jugador) => void;
  tmUsados: number;
  tmMax: number;
  /** Los tiempos muertos ya anotados de este equipo, para poder quitar uno. */
  tms: TiempoMuerto[];
  onQuitarTm: (tm: TiempoMuerto) => void;
  onTiempoMuerto: () => void;
  busy: boolean;
}) {
  const fondo = color || "#0f1923";

  return (
    // Las dos columnas eran idénticas salvo por el nombre del encabezado: en
    // un partido entre dos equipos del mismo club (MED_A vs MED_B) tocar la
    // columna equivocada asigna el gol al rival, y el planillero está mirando
    // la cancha. El color del equipo tiñe encabezado, borde y dorsales.
    <div
      className="overflow-hidden rounded-xl border-2 bg-white shadow-card"
      style={{ borderColor: fondo }}
    >
      <h4
        className="truncate px-2 py-2 text-center text-sm font-bold"
        style={{ backgroundColor: fondo, color: textoSobre(fondo) }}
      >
        {titulo}
      </h4>
      {/* El tiempo muerto va arriba: estaba al fondo, después de 15 jugadores,
          y es lo que el cronometrista necesita alcanzar rápido. */}
      <button
        onClick={onTiempoMuerto}
        disabled={busy || tmUsados >= tmMax}
        className="min-h-[40px] w-full border-b border-navy/10 text-xs font-semibold text-navy/70 transition-colors hover:bg-navy/5 disabled:opacity-40"
      >
        Tiempo muerto ({tmUsados}/{tmMax})
      </button>
      {tms.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-1 border-b border-navy/10 px-2 py-1.5">
          {[...tms]
            .sort((a, b) => a.numero - b.numero)
            .map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onQuitarTm(t)}
                  disabled={busy}
                  aria-label={`Quitar tiempo muerto ${t.numero} del minuto ${t.minuto}`}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-navy/5 px-2.5 text-[11px] font-semibold text-navy/70 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                >
                  TM {t.numero} · {t.minuto}&apos; <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
        </ul>
      )}
      <div className="space-y-1.5 p-2">
        {jugadores.length === 0 && (
          <p className="px-1 py-4 text-center text-xs text-navy/40">Sin plantel</p>
        )}
        {jugadores.map((j) => (
          <PlayerActionRow
            key={j.id}
            jugador={j}
            color={fondo}
            modo={modo}
            estado={estado.get(j.id)}
            onTap={() => onTap(j)}
            busy={busy}
          />
        ))}
      </div>
    </div>
  );
}

function PlayerActionRow({
  jugador,
  color,
  modo,
  estado,
  onTap,
  busy,
}: {
  jugador: Jugador;
  /** Color del equipo, para el dorsal. */
  color?: string;
  modo: Modo;
  estado?: EstadoJugador;
  onTap: () => void;
  busy: boolean;
}) {
  const descalificado = estado?.descalificado;
  const minutosExcl = useMinutosExclusion();
  return (
    <button
      onClick={onTap}
      disabled={busy || descalificado}
      aria-label={`${jugador.nombre} · ${modo === "GOL" ? "registrar gol" : "sanción"}`}
      className={`flex min-h-[48px] w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
        descalificado
          ? "cursor-not-allowed border-red-200 bg-red-50/60 opacity-70"
          : modo === "GOL"
            ? "border-navy/10 bg-white hover:border-gold hover:bg-gold/10 active:scale-[0.98]"
            : "border-navy/10 bg-white hover:border-navy/40 hover:bg-navy/5 active:scale-[0.98]"
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-display ${
          jugador.numero_camiseta == null ? "text-[10px]" : "text-sm"
        }`}
        style={
          descalificado
            ? { backgroundColor: "#ef4444", color: "#ffffff" }
            : { backgroundColor: color ?? "#0f1923", color: textoSobre(color ?? "#0f1923") }
        }
      >
        {camiseta(jugador.numero_camiseta)}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-sm font-semibold ${
            descalificado ? "text-navy/50 line-through" : "text-navy"
          }`}
        >
          {jugador.nombre}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs leading-none">
          {(estado?.goles ?? 0) > 0 && (
            <span className="text-sm font-bold text-gold-dark" title="Goles">
              {estado!.goles} {estado!.goles === 1 ? "gol" : "goles"}
            </span>
          )}
          {estado?.amonestado && (
            <span title="Amonestado" className="inline-flex">
              <MarcaEvento tipo="TARJETA_AMARILLA" className="h-3.5 w-2.5" />
            </span>
          )}
          {(estado?.exclusiones ?? 0) > 0 && (
            <span className="text-navy/60" title="Exclusiones">
              {minutosExcl}′×{estado!.exclusiones}
            </span>
          )}
          {descalificado && (
            <span className="font-semibold text-red-600">Descalificado</span>
          )}
        </span>
      </span>
    </button>
  );
}

function QuickSanctionMenu({
  jugador,
  minuto,
  onElegir,
  onCerrar,
  busy,
}: {
  jugador: Jugador;
  minuto: string;
  onElegir: (tipo: TipoEvento) => void;
  onCerrar: () => void;
  busy: boolean;
}) {
  const opciones: { tipo: TipoEvento; label: string; clase: string }[] = [
    {
      tipo: "TARJETA_AMARILLA",
      label: "Amonestación",
      clase: "border-amber-400 text-amber-700 hover:bg-amber-50",
    },
    {
      tipo: "EXCLUSION_2MIN",
      // 1' en grupos y 2' en la fase final (reglamento, punto 16).
      label: "Exclusión",
      clase: "border-navy/30 text-navy hover:bg-navy/5",
    },
    {
      tipo: "TARJETA_ROJA",
      label: "Descalificación",
      clase: "border-red-400 text-red-700 hover:bg-red-50",
    },
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Sanción para ${jugador.nombre}`}
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-cream p-4 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-navy font-display text-sm text-cream">
              {camiseta(jugador.numero_camiseta)}
            </span>
            <span className="font-semibold text-navy">{jugador.nombre}</span>
          </div>
          <span className="rounded-full bg-navy/10 px-3 py-1 text-sm font-semibold text-navy">
            Minuto {minuto || 0}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {opciones.map((o) => (
            <button
              key={o.tipo}
              onClick={() => onElegir(o.tipo)}
              disabled={busy}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 bg-white text-base font-bold transition-colors active:scale-[0.98] disabled:opacity-50 ${o.clase}`}
            >
              <MarcaEvento tipo={o.tipo} />
              {o.label}
            </button>
          ))}
        </div>
        <button
          onClick={onCerrar}
          className="mt-3 min-h-[44px] w-full rounded-xl text-sm font-semibold text-navy/60 hover:bg-navy/5"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function LiveEventFeedback({
  tone,
  mensaje,
}: {
  tone: "ok" | "err";
  mensaje: string;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div
        className={`max-w-sm rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg ${
          tone === "ok" ? "bg-emerald-600" : "bg-red-600"
        }`}
      >
        {mensaje}
      </div>
    </div>
  );
}
