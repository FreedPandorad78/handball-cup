import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hoyLocal } from "../../lib/format";

const m = vi.hoisted(() => ({ partidos: [] as unknown[], iniciar: vi.fn(), role: "PLANILLERO" }));
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: vi.fn(async () => m.partidos), iniciar: m.iniciar } }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ username: "plani", role: m.role }) }));

import { PlanillaInicio } from "./PlanillaInicio";

const hoy = hoyLocal();
const p = (id: number, over: Record<string, unknown> = {}) => ({
  id, fecha: hoy, hora: "09:00", cancha: "Coliseo", categoria: "CADETE_MASCULINO", estado: "PROGRAMADO",
  etapa: "PRIMER_TIEMPO", goles_local: null, goles_visitante: null, planilleros: [],
  equipo_local: { nombre: `Local ${id}` }, equipo_visitante: { nombre: `Visita ${id}` }, ...over,
});
const mesa = (username: string, rol = "ANOTADOR") => [{ planillero_id: 1, nombre: "X", username, rol }];

beforeEach(() => {
  m.partidos = [];
  m.role = "PLANILLERO";
  m.iniciar.mockReset();
});

describe("PlanillaInicio (inicio del planillero)", () => {
  it("muestra lo que juega ahora y lo de hoy, con su puesto", async () => {
    m.partidos = [
      p(1, { estado: "EN_CURSO", goles_local: 5, goles_visitante: 3, planilleros: mesa("plani") }),
      p(2, { hora: "10:20", planilleros: mesa("plani", "CRONOMETRISTA") }),
      p(3, { hora: "11:40" }),
    ];
    const onAbrir = vi.fn();
    render(<PlanillaInicio onAbrir={onAbrir} />);
    expect(await screen.findByText("Jugando ahora")).toBeInTheDocument();
    expect(screen.getByText("5:3")).toBeInTheDocument();
    expect(screen.getByText("Tu puesto: Anotador")).toBeInTheDocument();
    expect(screen.getByText("Tu puesto: Cronometrista")).toBeInTheDocument();
    expect(screen.getByText(/Sin mesa asignada/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Iniciar partido" })).toHaveLength(2);
    await userEvent.setup().click(screen.getByRole("button", { name: /Planillar Local 1/ }));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it("inicia el partido de hoy después de confirmar y lo abre", async () => {
    m.partidos = [p(2, { planilleros: mesa("plani") })];
    m.iniciar.mockResolvedValue({ ...p(2), estado: "EN_CURSO" });
    const onAbrir = vi.fn();
    const user = userEvent.setup();
    render(<PlanillaInicio onAbrir={onAbrir} />);
    await user.click(await screen.findByRole("button", { name: "Iniciar partido" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText(/Verifica que sea el partido/)).toBeInTheDocument();
    await user.click(within(dialogo).getByRole("button", { name: "Sí, iniciar" }));
    await waitFor(() => expect(m.iniciar).toHaveBeenCalledWith(2));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: 2, estado: "EN_CURSO" }));
  });

  it("si no se puede iniciar, lo dice y no abre nada", async () => {
    m.partidos = [p(2)];
    m.iniciar.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { error: { message: "El partido ya está en curso." } } } });
    const onAbrir = vi.fn();
    const user = userEvent.setup();
    render(<PlanillaInicio onAbrir={onAbrir} />);
    await user.click(await screen.findByRole("button", { name: "Iniciar partido" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sí, iniciar" }));
    expect(await screen.findByText("El partido ya está en curso.")).toBeInTheDocument();
    expect(onAbrir).not.toHaveBeenCalled();
  });

  it("sin partidos hoy lo dice, y muestra solo SUS próximos", async () => {
    m.partidos = [
      p(4, { fecha: "2999-01-02", planilleros: mesa("plani") }),
      p(5, { fecha: "2999-01-03" }), // sin mesa: no es suyo, no se lista
      p(6, { fecha: "2999-01-04", planilleros: mesa("otro") }),
    ];
    render(<PlanillaInicio onAbrir={vi.fn()} />);
    expect(await screen.findByText("Hoy no tienes partidos.")).toBeInTheDocument();
    expect(screen.getByText("Tus próximos partidos")).toBeInTheDocument();
    expect(screen.getByText(/Local 4/)).toBeInTheDocument();
    expect(screen.queryByText(/Local 5/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Local 6/)).not.toBeInTheDocument();
  });
});
