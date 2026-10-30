import { describe, expect, it } from "vitest";
import { faseLabel, opcionesFase } from "./fases";

describe("fases", () => {
  it("muestra el nombre legible de las fases conocidas", () => {
    expect(faseLabel("GRUPOS")).toBe("Fase de grupos");
    expect(faseLabel("TERCER_PUESTO")).toBe("Tercer puesto");
    expect(faseLabel("semifinal")).toBe("Semifinal");
  });

  it("deja tal cual una fase escrita a mano y vacío si no hay", () => {
    expect(faseLabel("Clasificación")).toBe("Clasificación");
    expect(faseLabel(null)).toBe("");
  });

  it("conserva una fase vieja como opción para no perderla al editar", () => {
    expect(opcionesFase("GRUPOS")).toHaveLength(6);
    const conVieja = opcionesFase("Clasificación");
    expect(conVieja).toHaveLength(7);
    expect(conVieja[conVieja.length - 1]).toEqual({ value: "Clasificación", label: "Clasificación" });
  });
});
