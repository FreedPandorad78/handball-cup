import { describe, expect, it } from "vitest";
import { GRUPO_FASE_FINAL, esFaseDeGrupos, etiquetaGrupo, faseFinalPendiente } from "./fases";

describe("fases", () => {
  it("reconoce la fase de grupos como el backend", () => {
    expect(esFaseDeGrupos("GRUPOS")).toBe(true);
    expect(esFaseDeGrupos("Clasificación")).toBe(true);
    expect(esFaseDeGrupos("")).toBe(true);
    expect(esFaseDeGrupos("SEMIFINAL")).toBe(false);
    expect(esFaseDeGrupos("TERCER_PUESTO")).toBe(false);
    expect(esFaseDeGrupos("QUINTO_PUESTO")).toBe(false);
  });
  it("la fase final se muestra como «Fase final»", () => {
    expect(etiquetaGrupo(GRUPO_FASE_FINAL)).toBe("Fase final");
    expect(etiquetaGrupo("B")).toBe("Grupo B");
  });
});

describe("faseFinalPendiente", () => {
  it("solo grupos: faltan semis y finales", () => {
    expect(faseFinalPendiente([{ fase: "GRUPOS" }])?.titulo).toBe("Semifinales y finales");
  });
  it("con semis cargadas: faltan final y tercer puesto", () => {
    expect(faseFinalPendiente([{ fase: "GRUPOS" }, { fase: "SEMIFINAL" }])?.titulo).toBe("Final y tercer puesto");
  });
  it("con la final cargada no falta nada", () => {
    expect(faseFinalPendiente([{ fase: "SEMIFINAL" }, { fase: "FINAL" }])).toBeNull();
  });
});
