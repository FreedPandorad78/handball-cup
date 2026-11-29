import { describe, expect, it } from "vitest";
import { confirmarEvento, fusionarConServidor, validarMinuto } from "./acta";
import type { Evento } from "../api/types";

const CTX = { maxMinuto: 60, etapa: "SEGUNDO_TIEMPO" } as const;

describe("validarMinuto", () => {
  it("toma el campo vacío como minuto 0", () => {
    // El bug que llegó a producción: la interfaz promete "se usará el minuto 0"
    // y la validación rechazaba el campo vacío, así que con la planilla recién
    // abierta tocar a un jugador no registraba nada.
    expect(validarMinuto("", CTX)).toEqual({ ok: true, minuto: 0 });
  });

  it("acepta un minuto escrito", () => {
    expect(validarMinuto("17", CTX)).toEqual({ ok: true, minuto: 17 });
  });

  it("acepta el minuto 0 escrito explícitamente", () => {
    expect(validarMinuto("0", CTX)).toEqual({ ok: true, minuto: 0 });
  });

  it("acepta el límite exacto", () => {
    expect(validarMinuto("60", CTX)).toEqual({ ok: true, minuto: 60 });
  });

  it("rechaza pasarse del límite", () => {
    const r = validarMinuto("61", CTX);
    expect(r.ok).toBe(false);
    expect(r).toHaveProperty("error", "El minuto no puede superar 60");
  });

  it("en el primer tiempo explica que el tiempo termina antes", () => {
    const r = validarMinuto("31", { maxMinuto: 30, etapa: "PRIMER_TIEMPO" });
    expect(r).toHaveProperty("error", "El 1er tiempo termina en el minuto 30");
  });

  it.each(["abc", "-1", "5.5", "1e3x", "12abc"])(
    "rechaza la entrada inválida %j",
    (valor) => {
      expect(validarMinuto(valor, CTX).ok).toBe(false);
    },
  );

  it("en el 2do tiempo no deja usar un minuto del 1er tiempo", () => {
    const segundo = { minMinuto: 25, maxMinuto: 50, etapa: "SEGUNDO_TIEMPO" } as const;
    expect(validarMinuto("1", segundo)).toEqual({
      ok: false,
      error: "En el 2do tiempo el minuto va de 25 a 50",
    });
    expect(validarMinuto("25", segundo)).toEqual({ ok: true, minuto: 25 });
    expect(validarMinuto("50", segundo)).toEqual({ ok: true, minuto: 50 });
  });

  it("en el 2do tiempo el campo vacío vale el inicio de esa mitad", () => {
    expect(
      validarMinuto("", { minMinuto: 25, maxMinuto: 50, etapa: "SEGUNDO_TIEMPO" }),
    ).toEqual({ ok: true, minuto: 25 });
  });

  it("con el acta reabierta (mínimo 0) se puede corregir el 1er tiempo", () => {
    expect(
      validarMinuto("3", { minMinuto: 0, maxMinuto: 50, etapa: "SEGUNDO_TIEMPO" }),
    ).toEqual({ ok: true, minuto: 3 });
  });

  it("trata los espacios en blanco como campo vacío", () => {
    // Number("  ") es 0. Coincide con la regla de "vacío = minuto 0", así que
    // se acepta en vez de mostrarle un error a quien solo tocó la barra.
    expect(validarMinuto("   ", CTX)).toEqual({ ok: true, minuto: 0 });
  });
});

/* ------------------------------------------------------------------------- */

function evento(parcial: Partial<Evento> = {}): Evento {
  return {
    id: 1,
    partido_id: 1,
    jugador_id: 10,
    equipo_id: 1,
    tipo: "GOL",
    minuto: 5,
    tiempo: "PRIMER_TIEMPO",
    orden_en_equipo: 1,
    client_event_id: null,
    created_at: null,
    ...parcial,
  };
}

describe("confirmarEvento", () => {
  it("reemplaza el provisional por el que devolvió el servidor", () => {
    const provisional = evento({ id: -1, client_event_id: "abc" });
    const real = evento({ id: 500, client_event_id: "abc" });

    const r = confirmarEvento([provisional], "abc", real);

    expect(r).toHaveLength(1);
    expect(r[0].id).toBe(500);
  });

  it("no toca los eventos de otras claves", () => {
    const otro = evento({ id: 7, client_event_id: "otra" });
    const r = confirmarEvento(
      [otro, evento({ id: -1, client_event_id: "abc" })],
      "abc",
      evento({ id: 500, client_event_id: "abc" }),
    );
    expect(r.map((e) => e.id).sort((a, b) => a - b)).toEqual([7, 500]);
  });

  it("conserva el evento si el acta se recargó antes de la confirmación", () => {
    // El auto-refresco de la planilla puede traer el evento YA guardado
    // mientras la respuesta del POST sigue viajando. Ese evento lleva el mismo
    // client_event_id, así que filtrar solo por la clave lo borraba de
    // pantalla: el planillero veía desaparecer un gol que sí se registró.
    const real = evento({ id: 500, client_event_id: "abc" });
    const r = confirmarEvento([real], "abc", real);
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe(500);
  });

  it("no duplica cuando conviven el provisional y el real recargado", () => {
    const provisional = evento({ id: -1, client_event_id: "abc" });
    const real = evento({ id: 500, client_event_id: "abc" });
    const r = confirmarEvento([provisional, real], "abc", real);
    expect(r.map((e) => e.id)).toEqual([500]);
  });

  it("descarta el evento si el servidor lo devuelve eliminado", () => {
    // El reintento sin señal llega después de que el gol fue borrado del acta:
    // pintarlo lo resucitaría en pantalla.
    const provisional = evento({ id: -1, client_event_id: "abc" });
    const real = evento({ id: 500, client_event_id: "abc", eliminado: true });

    expect(confirmarEvento([provisional], "abc", real)).toEqual([]);
  });
});

describe("fusionarConServidor", () => {
  const ev = (id: number, clave: string | null): Evento => ({
    id,
    partido_id: 1,
    jugador_id: 1,
    equipo_id: 1,
    tipo: "GOL",
    minuto: 3,
    tiempo: "PRIMER_TIEMPO",
    orden_en_equipo: null,
    client_event_id: clave,
    created_at: null,
  });

  it("trae lo que anotó el otro planillero de la mesa", () => {
    const local = [ev(10, "a")];
    const servidor = [ev(10, "a"), ev(11, "del-otro")];
    expect(fusionarConServidor(servidor, local).map((e) => e.id)).toEqual([10, 11]);
  });

  it("conserva los pendientes que el servidor todavía no tiene", () => {
    const local = [ev(10, "a"), ev(-1, "sin-senal")];
    const r = fusionarConServidor([ev(10, "a")], local);
    expect(r.map((e) => e.id)).toEqual([10, -1]);
  });

  it("no duplica un pendiente que ya llegó al servidor", () => {
    const local = [ev(-1, "llego")];
    const r = fusionarConServidor([ev(12, "llego")], local);
    expect(r.map((e) => e.id)).toEqual([12]);
  });

  it("lo borrado por el otro planillero desaparece", () => {
    const local = [ev(10, "a"), ev(11, "b")];
    const r = fusionarConServidor([ev(10, "a")], local);
    expect(r.map((e) => e.id)).toEqual([10]);
  });
});
