import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StandingsTable } from "./StandingsTable";
import type { PosicionFila } from "../../api/types";

const fila = (over: Partial<PosicionFila>): PosicionFila =>
  ({
    equipo_id: 1,
    nombre_equipo: "Tigres",
    categoria: "CADETE_MASCULINO",
    grupo: "A",
    pj: 3,
    pg: 2,
    pe: 0,
    pp: 1,
    gf: 90,
    gc: 80,
    dg: 10,
    pts: 4,
    ...over,
  }) as PosicionFila;

const columna = (sigla: string) => screen.getByRole("columnheader", { name: sigla });

describe("StandingsTable", () => {
  it("muestra todas las columnas, sin ocultar ninguna en el celular", () => {
    render(<StandingsTable filas={[fila({})]} />);
    for (const sigla of ["PJ", "PG", "PE", "PP", "GF", "GC", "DG", "PTS"]) {
      expect(columna(sigla)).not.toHaveClass("hidden");
    }
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("al deslizar en el celular quedan fijos el equipo y los puntos", () => {
    render(<StandingsTable filas={[fila({})]} />);
    // Posición y equipo en UNA celda fija: con dos, por la rendija entre ellas
    // se asomaba la columna PJ al deslizar del todo.
    const equipo = screen.getByRole("columnheader", { name: /Equipo/ });
    expect(equipo).toHaveClass("sticky", "left-0");
    expect(screen.getAllByRole("columnheader").filter((c) => c.classList.contains("left-0"))).toHaveLength(1);
    expect(screen.getByRole("cell", { name: /Tigres/ })).toHaveTextContent("1Tigres");
    expect(columna("PTS")).toHaveClass("sticky", "right-0");
    expect(columna("GF")).not.toHaveClass("sticky");
    // Desde tablet la tabla cabe entera y nada queda fijo.
    expect(columna("PTS")).toHaveClass("sm:static");
  });

  it("el traductor del navegador no cambia el nombre del equipo", () => {
    render(<StandingsTable filas={[fila({ nombre_equipo: "PUNTA ARENAS" })]} />);
    expect(screen.getByText("PUNTA ARENAS")).toHaveAttribute("translate", "no");
    expect(screen.getByText("PTS")).toHaveAttribute("translate", "no");
    expect(columna("PTS")).toHaveAttribute("title", "Puntos");
  });

  it("la diferencia positiva lleva signo +", () => {
    render(<StandingsTable filas={[fila({ dg: 10 }), fila({ equipo_id: 2, dg: -3 })]} />);
    expect(screen.getByText("+10")).toBeInTheDocument();
    expect(screen.getByText("-3")).toBeInTheDocument();
  });
});
