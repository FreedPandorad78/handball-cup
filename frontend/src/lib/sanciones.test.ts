import { describe, expect, it } from "vitest";
import { minutosParaEquipo, rojaConDosMinutos } from "./sanciones";

const roja = { tipo: "TARJETA_ROJA" as const, minuto: 12, jugador_id: 7 };

describe("rojaConDosMinutos", () => {
  it("la roja directa deja al equipo con uno menos", () => {
    expect(rojaConDosMinutos(roja, [roja])).toBe(true);
  });

  it("la roja de la 3.ª exclusión no los repite", () => {
    const excl = { tipo: "EXCLUSION_2MIN" as const, minuto: 12, jugador_id: 7 };
    expect(rojaConDosMinutos(roja, [excl, roja])).toBe(false);
  });

  it("una exclusión borrada no cuenta", () => {
    const excl = { tipo: "EXCLUSION_2MIN" as const, minuto: 12, jugador_id: 7, eliminado: true };
    expect(rojaConDosMinutos(roja, [excl, roja])).toBe(true);
  });

  it("una exclusión de otro jugador o de otro minuto no cuenta", () => {
    const otro = { tipo: "EXCLUSION_2MIN" as const, minuto: 12, jugador_id: 8 };
    const antes = { tipo: "EXCLUSION_2MIN" as const, minuto: 5, jugador_id: 7 };
    expect(rojaConDosMinutos(roja, [otro, antes, roja])).toBe(true);
  });

  it("solo aplica a la roja", () => {
    const gol = { tipo: "GOL" as const, minuto: 12, jugador_id: 7 };
    expect(rojaConDosMinutos(gol, [gol])).toBe(false);
  });
});

describe("minutosParaEquipo", () => {
  it("1 minuto en grupos, 2 minutos en la fase final", () => {
    expect(minutosParaEquipo(1)).toBe("1 minuto para el equipo");
    expect(minutosParaEquipo(2)).toBe("2 minutos para el equipo");
  });
});
