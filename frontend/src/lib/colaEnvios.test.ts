import { beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";

// Los módulos de API se simulan: acá se prueba la cola, no la red.
vi.mock("../api/eventosApi", () => ({
  eventosApi: { create: vi.fn() },
}));
vi.mock("../api/partidosApi", () => ({
  tiemposMuertosApi: { create: vi.fn() },
}));

import { eventosApi } from "../api/eventosApi";
import { tiemposMuertosApi } from "../api/partidosApi";
import {
  encolar,
  esFalloTemporal,
  leerCola,
  limpiarCola,
  nuevoId,
  procesarCola,
  quitarDeCola,
  totalPendientes,
} from "./colaEnvios";

const PARTIDO = 1;

function envioGol(id: string, minuto = 5) {
  return {
    id,
    tipo: "EVENTO" as const,
    payload: {
      partido_id: PARTIDO,
      equipo_id: 1,
      jugador_id: 10,
      tipo: "GOL" as const,
      minuto,
      client_event_id: id,
    },
  };
}

/** Error de red (sin respuesta del servidor), como una señal caída. */
function sinRed() {
  return new AxiosError("Network Error", "ERR_NETWORK");
}

/** Error con respuesta del servidor. */
function conStatus(status: number, mensaje = "no") {
  const err = new AxiosError(mensaje);
  err.response = { status, data: { error: { message: mensaje } } } as never;
  return err;
}

beforeEach(() => {
  vi.clearAllMocks();
  limpiarCola(PARTIDO);
});

describe("persistencia", () => {
  it("guarda y recupera los envíos", () => {
    encolar(PARTIDO, envioGol("a"));
    encolar(PARTIDO, envioGol("b"));
    expect(leerCola(PARTIDO).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("sobrevive a un localStorage con basura", () => {
    localStorage.setItem("mhc_cola_1", "{esto no es json");
    // Que la planilla se caiga porque el almacenamiento se corrompió sería
    // peor que perder la cola.
    expect(leerCola(PARTIDO)).toEqual([]);
  });

  it("quita un envío puntual sin tocar el resto", () => {
    encolar(PARTIDO, envioGol("a"));
    encolar(PARTIDO, envioGol("b"));
    expect(quitarDeCola(PARTIDO, "a").map((e) => e.id)).toEqual(["b"]);
  });

  it("cuenta los pendientes de todos los partidos", () => {
    encolar(PARTIDO, envioGol("a"));
    encolar(2, envioGol("b"));
    expect(totalPendientes()).toBe(2);
  });

  it("genera ids distintos", () => {
    expect(nuevoId()).not.toBe(nuevoId());
  });
});

describe("esFalloTemporal", () => {
  it("considera reintentable un fallo de red", () => {
    expect(esFalloTemporal(sinRed())).toBe(true);
  });

  it.each([500, 502, 503])("considera reintentable un %i", (s) => {
    expect(esFalloTemporal(conStatus(s))).toBe(true);
  });

  it("considera reintentable un 401: el token venció, no el dato", () => {
    expect(esFalloTemporal(conStatus(401))).toBe(true);
  });

  it.each([409, 422, 400])(
    "NO reintenta un %i: lo rechazó una regla del acta",
    (s) => {
      expect(esFalloTemporal(conStatus(s))).toBe(false);
    },
  );
});

describe("procesarCola", () => {
  it("envía todo y vacía la cola", async () => {
    vi.mocked(eventosApi.create).mockResolvedValue({ evento: { id: 1 } } as never);
    encolar(PARTIDO, envioGol("a"));
    encolar(PARTIDO, envioGol("b"));

    const restantes = await procesarCola(PARTIDO);

    expect(eventosApi.create).toHaveBeenCalledTimes(2);
    expect(restantes).toEqual([]);
  });

  it("respeta el orden en que se anotaron", async () => {
    const vistos: number[] = [];
    vi.mocked(eventosApi.create).mockImplementation(async (payload) => {
      vistos.push(payload.minuto);
      return { evento: { id: 1 } } as never;
    });
    encolar(PARTIDO, envioGol("a", 5));
    encolar(PARTIDO, envioGol("b", 9));
    encolar(PARTIDO, envioGol("c", 14));

    await procesarCola(PARTIDO);

    expect(vistos).toEqual([5, 9, 14]);
  });

  it("se detiene en el primer fallo de red y conserva lo pendiente", async () => {
    // Insistir sin señal solo gasta batería, y el orden de los goles importa.
    vi.mocked(eventosApi.create).mockRejectedValue(sinRed());
    encolar(PARTIDO, envioGol("a"));
    encolar(PARTIDO, envioGol("b"));

    const restantes = await procesarCola(PARTIDO);

    expect(eventosApi.create).toHaveBeenCalledTimes(1);
    expect(restantes.map((e) => e.id)).toEqual(["a", "b"]);
    expect(restantes[0].intentos).toBe(1);
    expect(restantes[0].rechazado).toBeFalsy();
  });

  it("marca como rechazado lo que el servidor no va a aceptar nunca", async () => {
    vi.mocked(eventosApi.create).mockRejectedValue(
      conStatus(422, "El jugador está descalificado"),
    );
    encolar(PARTIDO, envioGol("a"));

    const restantes = await procesarCola(PARTIDO);

    expect(restantes[0].rechazado).toBe(true);
    expect(restantes[0].error).toBe("El jugador está descalificado");
  });

  it("no reintenta lo ya rechazado, pero sigue con el resto", async () => {
    vi.mocked(eventosApi.create).mockRejectedValueOnce(conStatus(409));
    encolar(PARTIDO, envioGol("malo"));
    await procesarCola(PARTIDO);

    vi.mocked(eventosApi.create).mockResolvedValue({ evento: { id: 2 } } as never);
    vi.mocked(eventosApi.create).mockClear();
    encolar(PARTIDO, envioGol("bueno"));

    const restantes = await procesarCola(PARTIDO);

    expect(eventosApi.create).toHaveBeenCalledTimes(1);
    expect(restantes.map((e) => e.id)).toEqual(["malo"]);
  });

  it("no lanza dos pasadas a la vez sobre el mismo partido", async () => {
    // El intervalo de 15 s, el evento `online` y el botón "Reintentar" se
    // disparan casi juntos cuando vuelve la señal. Sin guard, cada uno leía la
    // misma cola y reenviaba los mismos goles.
    let resolver: (v: unknown) => void = () => {};
    vi.mocked(eventosApi.create).mockImplementation(
      () => new Promise((r) => (resolver = r)) as never,
    );
    encolar(PARTIDO, envioGol("a"));

    const primera = procesarCola(PARTIDO);
    const segunda = procesarCola(PARTIDO); // debe salirse de inmediato

    await segunda;
    expect(eventosApi.create).toHaveBeenCalledTimes(1);

    resolver({ evento: { id: 1 } });
    await primera;
  });

  it("libera el guard aunque un envío lance algo inesperado", async () => {
    // Si no, el partido quedaría "en vuelo" para siempre y no se reintentaría
    // en toda la jornada.
    vi.mocked(eventosApi.create).mockRejectedValue(sinRed());
    encolar(PARTIDO, envioGol("a"));
    await procesarCola(PARTIDO);

    vi.mocked(eventosApi.create).mockResolvedValue({ evento: { id: 1 } } as never);
    await procesarCola(PARTIDO);

    expect(leerCola(PARTIDO)).toEqual([]);
  });

  it("envía también los tiempos muertos", async () => {
    vi.mocked(tiemposMuertosApi.create).mockResolvedValue({ id: 3 } as never);
    encolar(PARTIDO, {
      id: "tm",
      tipo: "TIEMPO_MUERTO",
      payload: { partido_id: PARTIDO, equipo_id: 1, minuto: 12 },
    });

    await procesarCola(PARTIDO);

    expect(tiemposMuertosApi.create).toHaveBeenCalledTimes(1);
    expect(leerCola(PARTIDO)).toEqual([]);
  });

  it("informa cada resultado a quien llama", async () => {
    vi.mocked(eventosApi.create).mockResolvedValue({
      evento: { id: 99 },
    } as never);
    encolar(PARTIDO, envioGol("a"));

    const resultados: unknown[] = [];
    await procesarCola(PARTIDO, (r) => resultados.push(r));

    expect(resultados).toHaveLength(1);
    expect(resultados[0]).toMatchObject({ ok: true });
  });
});
