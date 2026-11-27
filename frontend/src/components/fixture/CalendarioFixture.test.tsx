import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Partido } from "../../api/types";

const m = vi.hoisted(() => ({ partidos: [] as unknown[], update: vi.fn(), intercambiar: vi.fn() }));
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: vi.fn(async () => m.partidos), update: m.update } }));
vi.mock("../../api/fixtureApi", () => ({ fixtureApi: { intercambiar: m.intercambiar } }));

import { CalendarioFixture, repetidos } from "./CalendarioFixture";

const eq = (id: number, nombre: string) => ({ id, nombre });
const p = (id: number, l: number, v: number, fecha: string, hora: string, cancha: string, estado = "PROGRAMADO") => ({
  id, equipo_local_id: l, equipo_visitante_id: v,
  equipo_local: eq(l, ["", "Halcones", "Leones", "Pumas", "Tigres"][l]),
  equipo_visitante: eq(v, ["", "Halcones", "Leones", "Pumas", "Tigres"][v]),
  fecha, hora, cancha, estado, categoria: "CADETE_MASCULINO", grupo: "A",
});

beforeEach(() => {
  m.partidos = [
    p(1, 1, 2, "2999-12-16", "08:00", "Cancha 1"),
    p(2, 3, 4, "2999-12-16", "08:00", "Cancha 2"),
    p(3, 1, 3, "2999-12-17", "09:20", "Cancha 1"),
  ];
  m.update.mockReset().mockResolvedValue({});
  m.intercambiar.mockReset().mockResolvedValue(undefined);
});

const app = () => render(<CalendarioFixture canchasConfig={["Cancha 1", "Cancha 2"]} />);
const partido = (nombre: RegExp) => screen.getByRole("button", { name: nombre });

describe("CalendarioFixture", () => {
  it("muestra el día como canchas × horas, con huecos libres", async () => {
    app();
    expect(await screen.findByRole("tab", { name: /16 de diciembre/ })).toHaveAttribute("aria-selected", "true");
    expect(partido(/Halcones vs Leones/)).toBeInTheDocument();
    expect(partido(/Pumas vs Tigres/)).toBeInTheDocument();
    // La hora del otro día aparece como fila con huecos libres.
    expect(screen.getByRole("button", { name: "Hueco libre: 09:20, Cancha 1" })).toBeDisabled();
  });

  it("toca un partido y luego un hueco libre para moverlo; se puede deshacer", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: /Halcones vs Leones/ }));
    expect(screen.getByText(/Elegiste/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hueco libre: 09:20, Cancha 2" }));
    await waitFor(() => expect(m.update).toHaveBeenCalledWith(1, { fecha: "2999-12-16", hora: "09:20", cancha: "Cancha 2" }));
    const aviso = await screen.findByRole("status");
    expect(aviso).toHaveTextContent(/Halcones vs Leones pasó a/);
    await user.click(within(aviso).getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(m.update).toHaveBeenLastCalledWith(1, { fecha: "2999-12-16", hora: "08:00", cancha: "Cancha 1" }));
  });

  it("toca dos partidos para intercambiarlos, también de días distintos", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: /Pumas vs Tigres/ }));
    await user.click(screen.getByRole("tab", { name: /17 de diciembre/ }));
    await user.click(partido(/Halcones vs Pumas/));
    await waitFor(() => expect(m.intercambiar).toHaveBeenCalledWith(2, 3));
    expect(await screen.findByText(/Intercambiados/)).toBeInTheDocument();
  });

  it("los partidos que ya empezaron no se mueven", async () => {
    m.partidos = [p(1, 1, 2, "2999-12-16", "08:00", "Cancha 1", "EN_CURSO")];
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: /ya empezó/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("no se mueve");
    expect(screen.queryByText(/Elegiste/)).not.toBeInTheDocument();
  });

  it("con los horarios de los ajustes hay huecos aunque nadie juegue a esa hora", async () => {
    render(<CalendarioFixture canchasConfig={["Cancha 1", "Cancha 2"]} horasConfig={["08:00", "10:40"]} />);
    expect(await screen.findByRole("button", { name: "Hueco libre: 10:40, Cancha 1" })).toBeInTheDocument();
  });

  it("avisa si un equipo juega dos veces el mismo día", async () => {
    m.partidos = [p(1, 1, 2, "2999-12-16", "08:00", "Cancha 1"), p(2, 1, 3, "2999-12-16", "09:20", "Cancha 1")];
    app();
    expect(await screen.findByText(/juega dos veces este día/)).toHaveTextContent("Halcones");
  });
});

describe("repetidos", () => {
  it("encuentra los equipos que aparecen más de una vez", () => {
    const lista = [p(1, 1, 2, "d", "h", "c"), p(2, 1, 3, "d", "h", "c")] as unknown as Partido[];
    expect([...repetidos(lista)]).toEqual([1]);
  });
});
