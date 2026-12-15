import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({
  camisetas: vi.fn(async () => []),
  finalizar: vi.fn(async () => ({})),
  // Devuelve el partido con los árbitros puestos (como el backend).
  asignarPorNombre: vi.fn(async (_id: number, nombres: string[]) => ({
    ...partido,
    arbitros: nombres.map((nombre, i) => ({ id: i + 1, nombre, activo: true })),
  })),
}));

// Prueba de humo de la planilla (2026-11-28): un cambio dejó dos hooks después
// de los «return» de carga y la planilla se caía apenas cargaba el partido.
// Esto la abre de verdad y revisa que se vea y que «Eliminar» pida confirmar.

const equipo = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null, categoria: "CADETE_MASCULINO", grupo: "A" });
const partido = {
  id: 1, equipo_local_id: 1, equipo_visitante_id: 2, equipo_local: equipo(1, "Leones"), equipo_visitante: equipo(2, "Pumas"),
  fecha: "2026-12-16", hora: "08:00", cancha: "Coliseo", estado: "EN_CURSO", goles_local: 1, goles_visitante: 0,
  marcador_visible: true, goles_local_t1: null, goles_visitante_t1: null, categoria: "CADETE_MASCULINO", grupo: "A",
  fase: "GRUPOS", duracion_tiempo: 30, tiempo_actual: "PRIMER_TIEMPO", etapa: "PRIMER_TIEMPO", minuto_maximo: 30,
  minuto_minimo: 0, planillero_nombre: null, planilleros: [], observaciones: null, arbitros: [], created_at: null, updated_at: null,
};
const evento = { id: 50, partido_id: 1, jugador_id: 10, equipo_id: 1, tipo: "GOL", minuto: 5, tiempo: "PRIMER_TIEMPO", orden_en_equipo: 1, client_event_id: "x", created_at: null, registrado_por: "otro" };

vi.mock("../../api/partidosApi", () => ({
  partidosApi: {
    acta: vi.fn(async () => ({ partido, eventos: [evento], tiempos_muertos: [] })),
    list: vi.fn(async () => []),
    camisetas: m.camisetas,
    finalizar: m.finalizar,
  },
  tiemposMuertosApi: { create: vi.fn() },
}));
vi.mock("../../api/jugadoresApi", () => ({
  jugadoresApi: {
    list: vi.fn(async ({ equipo_id }: { equipo_id: number }) =>
      equipo_id === 1
        ? [{ id: 10, nombre: "Andrés Soto", numero_camiseta: 7, equipo_id: 1, foto_url: null }]
        : [{ id: 20, nombre: "Carlos Peña", numero_camiseta: null, equipo_id: 2, foto_url: null }],
    ),
  },
}));
vi.mock("../../api/arbitrosApi", () => ({
  arbitrosApi: {
    list: vi.fn(async () => [{ id: 9, nombre: "Paula Henao", activo: true }]),
    asignarPorNombre: m.asignarPorNombre,
  },
}));
vi.mock("../../api/eventosApi", () => ({ eventosApi: { create: vi.fn(), remove: vi.fn(), deshacer: vi.fn() } }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ username: "admin", role: "ADMIN", isAdmin: true }) }));
vi.mock("../../hooks/useWakeLock", () => ({ useWakeLock: () => {} }));

import { PlanillaPage } from "./PlanillaPage";

describe("PlanillaPage (humo)", () => {
  it("abre el partido de la dirección sin caerse, con «s/n» y confirmación al eliminar", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("tab", { name: "Gol" })).toBeInTheDocument();
    expect(screen.getAllByText("s/n").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /Eliminar evento al minuto 5/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Gol de Andrés Soto al minuto 5");
  });

  it("avisa los jugadores sin número y la mesa se los pone", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole("button", { name: /1 jugador sin número de camiseta/ }));
    const campo = await screen.findByLabelText("Carlos Peña");
    await user.type(campo, "8");
    await user.click(screen.getByRole("button", { name: "Guardar números (1)" }));
    await waitFor(() => expect(m.camisetas).toHaveBeenCalledWith(1, [{ id: 20, numero_camiseta: 8 }]));
  });

  it("si el otro planillero ya anotó lo mismo, pregunta antes de repetirlo", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const minuto = (await screen.findAllByRole("spinbutton"))[0];
    await user.clear(minuto);
    await user.type(minuto, "5");
    await user.click(screen.getAllByRole("button", { name: /Andrés Soto/ })[0]);
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("¿Ya lo anotó tu compañero de mesa?");
    expect(dialogo).toHaveTextContent("al minuto 5");
  });

  it("los árbitros se escriben a mano (no hace falta que estén en la lista)", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole("button", { name: /Cierre del acta/ }));
    await user.type(screen.getByLabelText("Árbitro 1"), "  Juan   Pérez ");
    await user.type(screen.getByLabelText("Árbitro 2"), "Paula Henao");
    await user.click(screen.getByRole("button", { name: /Guardar árbitros/ }));
    await waitFor(() => expect(m.asignarPorNombre).toHaveBeenCalledWith(1, ["Juan Pérez", "Paula Henao"]));
  });

  it("no se cierra sin MVP; con MVP lo manda al finalizar", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole("button", { name: /Cierre del acta/ }));
    await user.type(screen.getByLabelText("Árbitro 1"), "Juan Pérez");
    await user.type(screen.getByLabelText("Árbitro 2"), "Paula Henao");
    await user.type(screen.getByLabelText("Nombre del planillero *"), "Marta");
    await user.click(screen.getByRole("button", { name: /Finalizar y publicar marcador/ }));
    expect(await screen.findByText("Elige el MVP del partido")).toBeInTheDocument();
    expect(m.finalizar).not.toHaveBeenCalled();

    // El goleador sale con sus goles para elegirlo sin hacer memoria.
    const select = screen.getByLabelText(/MVP del partido/);
    expect(screen.getByRole("option", { name: "#7 Andrés Soto · 1 gol" })).toBeInTheDocument();
    await user.selectOptions(select, "10");
    await user.click(screen.getByRole("button", { name: /Finalizar y publicar marcador/ }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("Andrés Soto como MVP");
    await user.click(screen.getByRole("button", { name: "Finalizar y publicar" }));
    await waitFor(() => expect(m.finalizar).toHaveBeenCalledWith(1, "Marta", undefined, 10));
  });
});
