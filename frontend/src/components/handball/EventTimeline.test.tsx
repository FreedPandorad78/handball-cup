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
