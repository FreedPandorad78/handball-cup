import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MatchCard } from "./MatchCard";
import type { Partido } from "../../api/types";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const partido = (extra: object) =>
  ({
    id: 3, fecha: "2026-12-17", hora: "09:00", cancha: "Coliseo Principal",
    categoria: "CADETE_FEMENINO", grupo: "A", fase: "GRUPOS",
    equipo_local_id: 1, equipo_visitante_id: 2,
    equipo_local: eq(1, "Leones"), equipo_visitante: eq(2, "Dynamo"),
    mvp: null, ...extra,
  }) as unknown as Partido;

const abrir = (p: Partido) => render(<MemoryRouter><MatchCard partido={p} /></MemoryRouter>);

describe("MatchCard", () => {
  it("en vivo muestra el marcador, el aviso y enlaza al detalle", () => {
    abrir(partido({ estado: "EN_CURSO", marcador_visible: true, goles_local: 7, goles_visitante: 5 }));
    expect(screen.getAllByText("En vivo")).toHaveLength(1); // la insignia
    expect(screen.getByRole("link").textContent).toMatch(/7\s*:\s*5/);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/partidos/3");
  });

  it("antes de empezar sale VS y no enlaza", () => {
    abrir(partido({ estado: "PROGRAMADO", marcador_visible: false, goles_local: null, goles_visitante: null }));
    expect(screen.getByText("VS")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
