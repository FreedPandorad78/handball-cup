import { describe, expect, it } from "vitest";
import type { InscripcionResumen, Persona } from "../api/inscripcionesApi";
import {
  aniosDeNacimiento,
  camisetasOcupadas,
  enlaceWhatsApp,
  fechaDePartes,
  formatoFecha,
  partesDeFecha,
  resumenProgreso,
} from "./inscripcion";

const resumen = (over: Partial<InscripcionResumen>): InscripcionResumen => ({
  id: 1,
  delegado_id: 1,
  delegado_nombre: "Profe",
  nombre_equipo: "Halcones",
  categoria: "CADETE_MASCULINO",
  estado: "BORRADOR",
  editable: true,
  observacion: null,
  equipo_id: null,
  total_jugadores: 0,
  total_asistentes: 0,
  fotos_pendientes: 0,
  faltantes: ["Inscribe al menos 7 jugadores (llevas 0)."],
  politica_version: null,
  politica_aceptada_at: null,
  enviada_at: null,
  revisada_at: null,
  created_at: null,
  updated_at: null,
  ...over,
});

describe("fecha de nacimiento en tres listas", () => {
  it("arma la fecha ISO con ceros a la izquierda", () => {
    expect(fechaDePartes({ dia: "5", mes: "3", anio: "2011" })).toBe("2011-03-05");
  });

  it("rechaza fechas incompletas o que no existen", () => {
    expect(fechaDePartes({ dia: "", mes: "3", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "31", mes: "2", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "29", mes: "2", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "29", mes: "2", anio: "2012" })).toBe("2012-02-29");
  });

  it("separa una fecha guardada para editarla", () => {
    expect(partesDeFecha("2011-03-05")).toEqual({ dia: "5", mes: "3", anio: "2011" });
    expect(partesDeFecha(null)).toEqual({ dia: "", mes: "", anio: "" });
    expect(fechaDePartes(partesDeFecha("2010-12-31"))).toBe("2010-12-31");
  });

  it("ofrece años desde hace 3 hasta hace 90, del más reciente al más viejo", () => {
    const anios = aniosDeNacimiento(new Date(2026, 10, 20));
    expect(anios[0]).toBe(2023);
    expect(anios[anios.length - 1]).toBe(1936);
  });

  it("muestra la fecha en palabras", () => {
    expect(formatoFecha("2011-03-05")).toBe("5 de marzo de 2011");
  });
});

describe("progreso de una inscripción", () => {
  it("una vacía arranca en cero", () => {
    expect(resumenProgreso(resumen({})).porcentaje).toBe(0);
  });

  it("sin faltantes está completa", () => {
    const r = resumenProgreso(resumen({ total_jugadores: 10, faltantes: [] }));
    expect(r.porcentaje).toBe(100);
    expect(r.texto).toMatch(/ya la puedes enviar/);
  });

  it("con faltantes nunca llega al 100 y dice qué falta", () => {
    const r = resumenProgreso(resumen({ total_jugadores: 7, fotos_pendientes: 1, faltantes: ["x"] }));
    expect(r.porcentaje).toBeLessThan(100);
    expect(r.texto).toBe("7 de 16 jugadores · 1 foto pendiente");
  });

  it("una enviada no muestra avance pendiente", () => {
    expect(resumenProgreso(resumen({ estado: "ENVIADA", editable: false, total_jugadores: 12 })).texto).toBe(
      "12 jugadores",
    );
  });
});

describe("ayudas", () => {
  it("las camisetas ocupadas excluyen a la persona que se edita", () => {
    const p = (id: number, n: number | null) => ({ id, numero_camiseta: n }) as Persona;
    const ocupadas = camisetasOcupadas([p(1, 7), p(2, 10), p(3, null)], 1);
    expect([...ocupadas]).toEqual([10]);
  });

  it("arma el enlace de WhatsApp solo con un número real", () => {
    expect(enlaceWhatsApp("Hola, ayuda", "+57 300 123 4567")).toBe(
      "https://wa.me/573001234567?text=Hola%2C%20ayuda",
    );
    expect(enlaceWhatsApp("Hola", "")).toBeNull();
  });
});
