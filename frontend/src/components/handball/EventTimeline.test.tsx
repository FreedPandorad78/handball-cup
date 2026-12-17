import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { EventTimeline } from "./EventTimeline";
import { MinutosExclusionContext } from "./MarcaEvento";
import type { Evento } from "../../api/types";

const roja = {
  id: 1, partido_id: 1, jugador_id: 7, equipo_id: 1, tipo: "TARJETA_ROJA", minuto: 12,
  tiempo: "PRIMER_TIEMPO", orden_en_equipo: null, client_event_id: "r", created_at: null,
} as unknown as Evento;
const equipos = [{ id: 1, nombre: "Leones" }] as never;

describe("EventTimeline · roja", () => {
  it("en grupos el equipo queda 1 minuto con uno menos", () => {
    render(
      <MinutosExclusionContext.Provider value={1}>
        <EventTimeline eventos={[roja]} equipos={equipos} />
      </MinutosExclusionContext.Provider>,
    );
    expect(screen.getByText("1 minuto para el equipo")).toBeInTheDocument();
    expect(screen.getByText("1'")).toBeInTheDocument();
  });

  it("en la fase final, 2 minutos", () => {
    render(
      <MinutosExclusionContext.Provider value={2}>
        <EventTimeline eventos={[roja]} equipos={equipos} />
      </MinutosExclusionContext.Provider>,
    );
    expect(screen.getByText("2 minutos para el equipo")).toBeInTheDocument();
  });
});

describe("EventTimeline · orden por mitad", () => {
  const ev = (id: number, minuto: number, tiempo: string | null, jugador_id: number) =>
    ({ ...roja, id, minuto, tiempo, jugador_id, tipo: "GOL" }) as unknown as Evento;
  const jugadores = [
    { id: 1, nombre: "Del primero" },
    { id: 2, nombre: "Del segundo" },
    { id: 3, nombre: "Viejo sin mitad" },
  ] as never;
  // El 2do tiempo anotado desde el minuto 1 no se mezcla con el 1ro.
  const eventos = [ev(10, 1, "SEGUNDO_TIEMPO", 2), ev(11, 15, "PRIMER_TIEMPO", 1), ev(12, 3, null, 3)];
  const orden = () => screen.getAllByText(/Del primero|Del segundo|Viejo/).map((n) => n.textContent);

  it("cronológico: todo el 1er tiempo antes del 2do", () => {
    render(<EventTimeline eventos={eventos} jugadores={jugadores} equipos={equipos} />);
    expect(orden()).toEqual(["Viejo sin mitad", "Del primero", "Del segundo"]);
  });

  it("en la planilla (reciente primero): el 2do tiempo arriba", () => {
    render(<EventTimeline eventos={eventos} jugadores={jugadores} equipos={equipos} orden="reciente-primero" />);
    expect(orden()).toEqual(["Del segundo", "Del primero", "Viejo sin mitad"]);
    const rotulos = screen.getAllByRole("separator").map((n) => n.textContent);
    expect(rotulos).toEqual(["2.º tiempo", "1.er tiempo"]);
  });

  it("con un solo tiempo no pone separador", () => {
    render(<EventTimeline eventos={[ev(11, 15, "PRIMER_TIEMPO", 1)]} jugadores={jugadores} equipos={equipos} />);
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });
});
