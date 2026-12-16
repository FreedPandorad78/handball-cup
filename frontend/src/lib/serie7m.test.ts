import { describe, expect, it } from "vitest";
import { textoSerie7m } from "./serie7m";

const eq = (nombre: string) => ({ nombre }) as never;

describe("textoSerie7m", () => {
  it("dice quién ganó la serie", () => {
    expect(textoSerie7m({ goles_7m_local: 3, goles_7m_visitante: 4, equipo_local: eq("Leones"), equipo_visitante: eq("Pumas") }))
      .toBe("Pumas gana 4–3 en 7 m");
  });
  it("sin serie no dice nada", () => {
    expect(textoSerie7m({ goles_7m_local: null, goles_7m_visitante: null, equipo_local: eq("A"), equipo_visitante: eq("B") })).toBeNull();
    expect(textoSerie7m({ equipo_local: eq("A"), equipo_visitante: eq("B") })).toBeNull();
  });
});
