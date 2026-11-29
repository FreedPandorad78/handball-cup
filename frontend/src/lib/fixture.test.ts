import { describe, expect, it } from "vitest";
import { diasEntre, gruposSolos, partidosDeGrupo, sortearGrupos } from "./fixture";

describe("diasEntre", () => {
  it("incluye los dos extremos y cruza de mes", () => {
    expect(diasEntre("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
  it("vacío si el rango está al revés o mal escrito", () => {
    expect(diasEntre("2026-12-20", "2026-12-16")).toEqual([]);
    expect(diasEntre("", "2026-12-16")).toEqual([]);
  });
  it("no pasa del máximo", () => {
    expect(diasEntre("2026-01-01", "2026-12-31", 31)).toHaveLength(31);
  });
});

describe("sortearGrupos", () => {
  it("reparte parejo en el número de grupos pedido", () => {
    const g = sortearGrupos([1, 2, 3, 4, 5, 6, 7], 2);
    const valores = Object.values(g);
    expect(valores.filter((x) => x === "A")).toHaveLength(4);
    expect(valores.filter((x) => x === "B")).toHaveLength(3);
    expect(Object.keys(g).map(Number).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("un grupo deja a todos en A", () => {
    expect(new Set(Object.values(sortearGrupos([1, 2, 3], 1)))).toEqual(new Set(["A"]));
  });
  it("mezcla según el azar", () => {
    const a = sortearGrupos([1, 2, 3, 4], 2, () => 0);
    const b = sortearGrupos([1, 2, 3, 4], 2, () => 0.99);
    expect(a).not.toEqual(b);
  });
});

describe("ayudas", () => {
  it("cuenta partidos de todos contra todos", () => {
    expect(partidosDeGrupo(4)).toBe(6);
    expect(partidosDeGrupo(5)).toBe(10);
  });
  it("detecta grupos de un solo equipo", () => {
    expect(gruposSolos({ 1: "A", 2: "A", 3: "B", 4: "C" })).toEqual(["B", "C"]);
    expect(gruposSolos({ 1: "A", 2: "A" })).toEqual([]);
  });
});

describe("horariosDelDia", () => {
  it("de la primera hora hasta la última, cada N minutos", async () => {
    const { horariosDelDia } = await import("./fixture");
    expect(horariosDelDia("08:00", "11:00", 80)).toEqual(["08:00", "09:20", "10:40"]);
    expect(horariosDelDia("08:00", "08:00", 80)).toEqual(["08:00"]);
    expect(horariosDelDia("x", "11:00", 80)).toEqual([]);
  });
});
