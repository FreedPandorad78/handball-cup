import { describe, expect, it } from "vitest";
import { GRUPO_FASE_FINAL, esFaseDeGrupos, etiquetaGrupo } from "./fases";

describe("fases", () => {
  it("reconoce la fase de grupos como el backend", () => {
    expect(esFaseDeGrupos("GRUPOS")).toBe(true);
    expect(esFaseDeGrupos("Clasificación")).toBe(true);
    expect(esFaseDeGrupos("")).toBe(true);
    expect(esFaseDeGrupos("SEMIFINAL")).toBe(false);
    expect(esFaseDeGrupos("TERCER_PUESTO")).toBe(false);
  });
  it("la fase final se muestra como «Fase final»", () => {
    expect(etiquetaGrupo(GRUPO_FASE_FINAL)).toBe("Fase final");
    expect(etiquetaGrupo("B")).toBe("Grupo B");
  });
});
