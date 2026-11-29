import type { Evento, Partido } from "../api/types";

/**
 * Lógica pura del acta.
 *
 * Vive fuera de PlanillaPage porque es donde están las reglas que más caro
 * sale equivocar —el minuto con el que entra un gol, qué se pinta cuando el
 * servidor confirma— y dentro de un componente de 1.400 líneas no había forma
 * de probarlas sin montar la página entera.
 */

export type MinutoValidado =
  | { ok: true; minuto: number }
  | { ok: false; error: string };

/**
 * Interpreta el campo "minuto de registro" de la planilla.
 *
 * El campo VACÍO vale el mínimo de la etapa (0, o el inicio del 2do tiempo),
 * que es lo que el texto de ayuda promete justo debajo
 * ("se usará el minuto 0"). Antes se rechazaba: con la planilla recién
 * abierta, tocar a un jugador no registraba el gol y solo salía «Ingresa un
 * minuto válido», contradiciendo a la propia interfaz — el planillero tenía
 * que teclear el minuto antes de cada anotación, en medio del partido.
 */
export function validarMinuto(
  valor: string,
  {
    minMinuto = 0,
    maxMinuto,
    etapa,
  }: { minMinuto?: number; maxMinuto: number; etapa: Partido["etapa"] },
): MinutoValidado {
  const n = valor.trim() === "" ? minMinuto : Number(valor);

  if (!Number.isInteger(n) || n < 0) {
    return { ok: false, error: "Ingresa un minuto válido" };
  }
  if (n < minMinuto) {
    return {
      ok: false,
      error: `En el 2do tiempo el minuto va de ${minMinuto} a ${maxMinuto}`,
    };
  }
  if (n > maxMinuto) {
    return {
      ok: false,
      error:
        etapa === "PRIMER_TIEMPO"
          ? `El 1er tiempo termina en el minuto ${maxMinuto}`
          : `El minuto no puede superar ${maxMinuto}`,
    };
  }
  return { ok: true, minuto: n };
}

/**
 * Reemplaza el evento provisional por el que confirmó el servidor.
 *
 * La planilla pinta el gol antes de saber si el servidor lo recibió: en cancha
 * no se puede esperar a la red. Esta función cierra ese ciclo.
 */
export function confirmarEvento(
  eventos: Evento[],
  clave: string,
  real: Evento,
): Evento[] {
  // Quita el provisional: comparte client_event_id con el real, pero no es él
  // (los provisionales llevan id negativo). La excepción por id NO es un
  // detalle: si el acta se recargó mientras viajaba la respuesta, el evento
  // REAL ya está en la lista y también lleva ese client_event_id. Filtrando
  // solo por la clave se borraba de pantalla un gol que sí estaba guardado.
  const sinProvisional = eventos.filter(
    (e) => e.client_event_id !== clave || e.id === real.id,
  );

  // El servidor confirma un evento que entretanto fue borrado del acta: pasa
  // cuando se anota sin señal, se borra, y recién después sale el reintento
  // que el celular tenía guardado. No se pinta, que es lo que el acta dice.
  if (real.eliminado) {
    return sinProvisional.filter((e) => e.id !== real.id);
  }

  return sinProvisional.some((e) => e.id === real.id)
    ? sinProvisional
    : [...sinProvisional, real];
}

/**
 * Combina el acta que devuelve el servidor con lo que este celular todavía no
 * logró enviar.
 *
 * La mesa son DOS planilleros con su propio celular. Cada uno veía solo lo que
 * anotaba él: los marcadores de los dos no coincidían y el tiempo muerto que
 * cargaba el cronometrista no aparecía en la planilla del anotador. Ahora la
 * planilla relee el acta cada pocos segundos y la fusiona con esto.
 *
 * Del servidor sale todo lo confirmado (de los dos planilleros). De lo local
 * solo se conservan los registros provisionales (id negativo) que el servidor
 * aún no tiene; si ya llegaron —mismo client_event_id—, manda la versión del
 * servidor y el provisional se descarta para no contarlo dos veces.
 */
export function fusionarConServidor<
  T extends { id: number; client_event_id?: string | null },
>(servidor: T[], locales: T[]): T[] {
  const enServidor = new Set(
    servidor.map((e) => e.client_event_id).filter((c): c is string => Boolean(c)),
  );
  const pendientes = locales.filter(
    (e) => e.id < 0 && !(e.client_event_id && enServidor.has(e.client_event_id)),
  );
  return [...servidor, ...pendientes];
}
