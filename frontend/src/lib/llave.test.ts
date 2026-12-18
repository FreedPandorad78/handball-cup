import { describe, expect, it } from "vitest";
import type { Partido } from "../api/types";
import { armarLlave } from "./llave";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const p = (id: number, fase: string, hora: string, l: string, v: string, extra: object = {}) =>
  ({
    id, fase, hora, fecha: fase === "SEMIFINAL" ? "2026-12-18" : "2026-12-19",
    categoria: "INFANTIL_MASCULINO", grupo: "FF", estado: "PROGRAMADO", cancha: "Coliseo Principal",
    equipo_local: eq(id * 10, l), equipo_visitante: eq(id * 10 + 1, v),
    marcador_visible: false, goles_local: null, goles_visitante: null,
    goles_7m_local: null, goles_7m_visitante: null, ...extra,
  }) as unknown as Partido;
const fin = (gl: number, gv: number, extra: object = {}) => ({
  estado: "FINALIZADO", marcador_visible: true, goles_local: gl, goles_visitante: gv, ...extra,
});

describe("armarLlave", () => {
  it("sin partidos creados muestra de dónde sale cada equipo", () => {
    const k = armarLlave("INFANTIL_MASCULINO", []);
    expect(k.semis![0].local.nombre).toBe("1.º del grupo");
    expect(k.semis![0].visitante.nombre).toBe("4.º del grupo");
    expect(k.semis![1].cuando).toBe("Vie 18 · 15:00");
    expect(k.final.local.nombre).toBe("Ganador semifinal 1");
    expect(k.tercer.visitante.nombre).toBe("Eliminado semifinal 2");
    expect(k.quinto).toBeNull();
    expect(k.campeon).toBeNull();
  });

  it("con las semis jugadas pasa ganadores a la final y perdedores al tercer puesto", () => {
    const k = armarLlave("INFANTIL_MASCULINO", [
      p(2, "SEMIFINAL", "15:00", "Colombo", "Corazonista B", fin(20, 20, { goles_7m_local: 3, goles_7m_visitante: 4 })),
      p(1, "SEMIFINAL", "14:00", "Corazonista A", "Leones", fin(25, 10)),
    ]);
    // La semi 1 es la de las 14:00 aunque llegue segunda.
    expect(k.semis![0].local).toMatchObject({ nombre: "Corazonista A", goles: 25, ganador: true });
    expect(k.final.local.nombre).toBe("Corazonista A");
    expect(k.final.visitante.nombre).toBe("Corazonista B"); // ganó en 7 m
    expect(k.tercer.local.nombre).toBe("Leones");
    expect(k.tercer.visitante.nombre).toBe("Colombo");
    expect(k.semis![1].cuando).toBe("Vie 18 · 15:00"); // la hora real del partido
  });

  it("con la final jugada marca al campeón", () => {
    const k = armarLlave("INFANTIL_MASCULINO", [p(3, "FINAL", "14:00", "Corazonista A", "Corazonista B", fin(18, 21))]);
    expect(k.campeon).toBe("Corazonista B");
  });

  it("infantil femenino no tiene semis: final 1.º vs 2.º y quinto puesto", () => {
    const k = armarLlave("INFANTIL_FEMENINO", []);
    expect(k.semis).toBeNull();
    expect(k.final.local.nombre).toBe("1.º del grupo");
    expect(k.tercer.local.nombre).toBe("3.º del grupo");
    expect(k.quinto?.cuando).toBe("Sáb 19 · 09:00");
  });
});
