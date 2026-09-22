import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RastroEliminados } from "./RastroEliminados";
import type { Equipo, Evento, Jugador } from "../../api/types";

const EQUIPOS = [
  { id: 1, nombre: "CORAZONISTA MED_B" },
  { id: 2, nombre: "COLBOY" },
] as Equipo[];

const JUGADORES = [
  { id: 10, nombre: "Simón Quintero", numero_camiseta: 1, equipo_id: 1 },
] as Jugador[];

function evento(parcial: Partial<Evento> = {}): Evento {
  return {
    id: 1,
    partido_id: 1,
    jugador_id: 10,
    equipo_id: 1,
    tipo: "GOL",
    minuto: 7,
    tiempo: "PRIMER_TIEMPO",
    orden_en_equipo: 1,
    client_event_id: null,
    created_at: null,
    ...parcial,
  };
}

const ELIMINADO = evento({
  id: 500,
  eliminado: true,
  registrado_por: "planillero1",
  registrado_por_rol: "PLANILLERO",
  eliminado_por: "organizador",
  eliminado_por_rol: "ADMIN",
  eliminado_en: "2026-09-22T22:22:26+00:00",
});

describe("RastroEliminados", () => {
  it("muestra quién anotó y quién eliminó", () => {
    render(
      <RastroEliminados
        eventos={[ELIMINADO]}
        jugadores={JUGADORES}
        equipos={EQUIPOS}
      />,
    );
    expect(screen.getByText(/Simón Quintero/)).toBeInTheDocument();
    expect(screen.getByText(/planillero1/)).toBeInTheDocument();
    expect(screen.getByText(/organizador/)).toBeInTheDocument();
    expect(screen.getByText("CORAZONISTA MED_B")).toBeInTheDocument();
  });

  it("filtra los eventos vigentes aunque le pasen el acta entera", () => {
    // El filtro vive dentro del componente justamente para que nadie muestre
    // por error goles válidos como si estuvieran borrados.
    render(
      <RastroEliminados
        eventos={[evento({ id: 1 }), ELIMINADO, evento({ id: 2, minuto: 30 })]}
        jugadores={JUGADORES}
        equipos={EQUIPOS}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(/1 evento eliminado/)).toBeInTheDocument();
  });

  it("muestra el estado vacío cuando no se borró nada", () => {
    render(
      <RastroEliminados
        eventos={[evento({ id: 1 }), evento({ id: 2 })]}
        jugadores={JUGADORES}
        equipos={EQUIPOS}
      />,
    );
    expect(screen.getByText("Sin eliminaciones")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("concuerda el plural", () => {
    render(
      <RastroEliminados
        eventos={[ELIMINADO, evento({ id: 501, eliminado: true, minuto: 20 })]}
        jugadores={JUGADORES}
        equipos={EQUIPOS}
      />,
    );
    expect(screen.getByText(/2 eventos eliminados/)).toBeInTheDocument();
  });

  it("ordena por minuto", () => {
    render(
      <RastroEliminados
        eventos={[
          evento({ id: 2, eliminado: true, minuto: 40 }),
          evento({ id: 1, eliminado: true, minuto: 5 }),
        ]}
        jugadores={JUGADORES}
        equipos={EQUIPOS}
      />,
    );
    const minutos = screen
      .getAllByRole("listitem")
      .map((li) => li.textContent?.match(/min (\d+)/)?.[1]);
    expect(minutos).toEqual(["5", "40"]);
  });

  it("no se cae si falta el jugador o el equipo en las listas", () => {
    // Pasa si el plantel cambió después del partido.
    render(<RastroEliminados eventos={[ELIMINADO]} />);
    expect(screen.getByText(/Jugador #10/)).toBeInTheDocument();
    expect(screen.getByText(/Equipo #1/)).toBeInTheDocument();
  });
});
