import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  it("en el celular muestra siempre PJ, DG y PTS; el resto queda para la vista completa", () => {
    render(<StandingsTable filas={[fila({})]} />);
    for (const sigla of ["PJ", "DG", "PTS"]) {
      expect(columna(sigla)).not.toHaveClass("hidden");
    }
    for (const sigla of ["PG", "GF", "GC"]) {
      expect(columna(sigla)).toHaveClass("hidden", "sm:table-cell");
    }
  });

  it("'Ver tabla completa' muestra todas las columnas", async () => {
    const user = userEvent.setup();
    render(<StandingsTable filas={[fila({})]} />);
    await user.click(screen.getByRole("button", { name: /Ver tabla completa/ }));
    expect(columna("PG")).not.toHaveClass("hidden");
    expect(columna("GF")).not.toHaveClass("hidden");
    expect(screen.getByRole("button", { name: "Ver tabla resumida" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("la diferencia positiva lleva signo +", () => {
    render(<StandingsTable filas={[fila({ dg: 10 }), fila({ equipo_id: 2, dg: -3 })]} />);
    expect(screen.getByText("+10")).toBeInTheDocument();
    expect(screen.getByText("-3")).toBeInTheDocument();
  });
});
