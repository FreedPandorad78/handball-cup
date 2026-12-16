import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({
  camisetas: vi.fn(async () => []),
  finalizar: vi.fn(async () => ({})),
  quitarTm: vi.fn(async () => undefined),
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
  tiemposMuertosApi: { create: vi.fn(), remove: m.quitarTm },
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
import { partidosApi } from "../../api/partidosApi";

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
    await waitFor(() => expect(m.finalizar).toHaveBeenCalledWith(1, "Marta", undefined, 10, undefined));
  });

  it("final empatada: pide los 7 m, no deja cerrarlos iguales y los manda", async () => {
    const golVisita = { ...evento, id: 51, jugador_id: 20, equipo_id: 2, minuto: 9, client_event_id: "y" };
    const original = vi.mocked(partidosApi.acta).getMockImplementation()!;
    vi.mocked(partidosApi.acta).mockImplementation(async () => ({
      partido: { ...partido, fase: "FINAL" }, eventos: [evento, golVisita], tiempos_muertos: [],
    }) as never);
    m.finalizar.mockClear();
    m.asignarPorNombre.mockImplementationOnce(async (_id: number, nombres: string[]) => ({
      ...partido,
      fase: "FINAL",
      arbitros: nombres.map((nombre, i) => ({ id: i + 1, nombre, activo: true })),
    }));
    try {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
          <Routes>
            <Route path="/staff/planilla" element={<PlanillaPage />} />
          </Routes>
        </MemoryRouter>,
      );
      // En la fase final hay 3 tiempos muertos por equipo.
      expect(await screen.findAllByRole("button", { name: "Tiempo muerto (0/3)" })).toHaveLength(2);
      await user.click(screen.getByRole("button", { name: /Cierre del acta/ }));
      await user.type(screen.getByLabelText("Árbitro 1"), "Juan Pérez");
      await user.type(screen.getByLabelText("Árbitro 2"), "Paula Henao");
      await user.type(screen.getByLabelText("Nombre del planillero *"), "Marta");
      await user.selectOptions(screen.getByLabelText(/MVP del partido/), "10");
      const boton = screen.getByRole("button", { name: /Finalizar y publicar marcador/ });

      await user.click(boton);
      expect(await screen.findByText("Empate: anota los lanzamientos de 7 m de cada equipo")).toBeInTheDocument();
      await user.type(screen.getByLabelText("Leones"), "3");
      await user.type(screen.getByLabelText("Pumas"), "3");
      await user.click(boton);
      expect(await screen.findByText("Los 7 m no pueden quedar empatados")).toBeInTheDocument();
      expect(m.finalizar).not.toHaveBeenCalled();

      await user.clear(screen.getByLabelText("Pumas"));
      await user.type(screen.getByLabelText("Pumas"), "4");
      await user.click(boton);
      expect(await screen.findByRole("dialog")).toHaveTextContent("Pumas gana 4–3 en 7 m");
      await user.click(screen.getByRole("button", { name: "Finalizar y publicar" }));
      await waitFor(() =>
        expect(m.finalizar).toHaveBeenCalledWith(1, "Marta", undefined, 10, { local: 3, visitante: 4 }),
      );
    } finally {
      vi.mocked(partidosApi.acta).mockImplementation(original);
    }
  });

  it("en grupos el tiempo muerto es 1 por tiempo (2 por partido)", async () => {
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findAllByRole("button", { name: "Tiempo muerto (0/2)" })).toHaveLength(2);
  });

  it("en grupos la exclusión se marca 1' (en la fase final, 2')", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
        <Routes>
          <Route path="/staff/planilla" element={<PlanillaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole("tab", { name: "Sanción" }));
    await user.click(screen.getAllByRole("button", { name: /Andrés Soto/ })[0]);
    const boton = await screen.findByRole("button", { name: /Exclusión/ });
    expect(boton).toHaveTextContent("1'");
    expect(boton).not.toHaveTextContent("2'");
  });

  it("un acta reabierta pide aceptar la precaución antes de editar", async () => {
    const original = vi.mocked(partidosApi.acta).getMockImplementation()!;
    vi.mocked(partidosApi.acta).mockImplementation(async () => ({
      partido: { ...partido, id: 2, acta_reabierta: true }, eventos: [evento], tiempos_muertos: [],
    }) as never);
    try {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={["/staff/planilla?partido=2"]}>
          <Routes>
            <Route path="/staff/planilla" element={<PlanillaPage />} />
          </Routes>
        </MemoryRouter>,
      );
      expect(await screen.findByText("Vas a editar un acta oficial")).toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: "Gol" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Entendido, voy a corregir" }));
      expect(await screen.findByRole("tab", { name: "Gol" })).toBeInTheDocument();
      expect(screen.getByText("Estás corrigiendo un acta oficial")).toBeInTheDocument();
    } finally {
      vi.mocked(partidosApi.acta).mockImplementation(original);
      sessionStorage.clear();
    }
  });

  it("al corregir un acta sin mesa firman los que la cerraron, sin pedir el nombre", async () => {
    const original = vi.mocked(partidosApi.acta).getMockImplementation()!;
    const reabierto = { ...partido, id: 3, acta_reabierta: true, planillero_nombre: "Marta Gómez" };
    vi.mocked(partidosApi.acta).mockImplementation(async () => ({
      partido: reabierto, eventos: [evento], tiempos_muertos: [],
    }) as never);
    m.asignarPorNombre.mockImplementationOnce((async (_id: number, nombres: string[]) => ({
      ...reabierto,
      arbitros: nombres.map((nombre, i) => ({ id: i + 1, nombre, activo: true })),
    })) as never);
    m.finalizar.mockClear();
    try {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={["/staff/planilla?partido=3"]}>
          <Routes>
            <Route path="/staff/planilla" element={<PlanillaPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await user.click(await screen.findByRole("button", { name: "Entendido, voy a corregir" }));
      await user.click(await screen.findByRole("button", { name: /Cierre del acta/ }));
      expect(screen.getByText("Firman el acta (quienes la cerraron)")).toBeInTheDocument();
      expect(screen.queryByLabelText("Nombre del planillero *")).not.toBeInTheDocument();
      await user.type(screen.getByLabelText("Árbitro 1"), "Juan Pérez");
      await user.type(screen.getByLabelText("Árbitro 2"), "Paula Henao");
      await user.selectOptions(screen.getByLabelText(/MVP del partido/), "10");
      await user.click(screen.getByRole("button", { name: /Finalizar y publicar marcador/ }));
      await user.click(await screen.findByRole("button", { name: "Finalizar y publicar" }));
      await waitFor(() => expect(m.finalizar).toHaveBeenCalledWith(3, "Marta Gómez", undefined, 10, undefined));
    } finally {
      vi.mocked(partidosApi.acta).mockImplementation(original);
      sessionStorage.clear();
    }
  });

  it("se puede quitar un tiempo muerto anotado por error, con confirmación", async () => {
    const original = vi.mocked(partidosApi.acta).getMockImplementation()!;
    const tm = { id: 77, partido_id: 1, equipo_id: 1, numero: 1, minuto: 4, client_event_id: "tm", created_at: null };
    vi.mocked(partidosApi.acta).mockImplementation(async () => ({
      partido, eventos: [evento], tiempos_muertos: [tm],
    }) as never);
    try {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={["/staff/planilla?partido=1"]}>
          <Routes>
            <Route path="/staff/planilla" element={<PlanillaPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await user.click(await screen.findByRole("button", { name: "Quitar tiempo muerto 1 del minuto 4" }));
      expect(await screen.findByRole("dialog")).toHaveTextContent("tiempo muerto #1 (minuto 4)");
      await user.click(screen.getByRole("button", { name: "Quitar" }));
      await waitFor(() => expect(m.quitarTm).toHaveBeenCalledWith(77));
      expect(await screen.findAllByRole("button", { name: "Tiempo muerto (0/2)" })).toHaveLength(2);
    } finally {
      vi.mocked(partidosApi.acta).mockImplementation(original);
    }
  });
});
