import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({
  paraVerificar: vi.fn(),
  verificar: vi.fn(async () => ({})),
  reabrir: vi.fn(async () => ({})),
  role: "ESTADISTICAS" as string,
}));

vi.mock("../../api/partidosApi", () => ({
  partidosApi: { paraVerificar: m.paraVerificar, verificar: m.verificar, reabrir: m.reabrir },
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ role: m.role }) }));

import { VerificacionPage } from "./VerificacionPage";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const partido = (id: number, extra: object = {}) => ({
  id, fecha: "2026-12-16", hora: "09:00", cancha: "Coliseo Principal", categoria: "CADETE_MASCULINO",
  fase: "GRUPOS", estado: "FINALIZADO", goles_local: 20, goles_visitante: 18,
  equipo_local: eq(1, "Leones"), equipo_visitante: eq(2, "Pumas"), mvp: null,
  verificacion: { estado: "PENDIENTE", nota: null, por: null, en: null }, acta_reabierta: false, ...extra,
});

const pagina = () =>
  render(
    <MemoryRouter initialEntries={["/reportes/verificacion"]}>
      <Routes>
        <Route path="/reportes/verificacion" element={<VerificacionPage base="/reportes" />} />
        <Route path="/reportes/planilla" element={<p>Planilla abierta</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("VerificacionPage", () => {
  it("cuenta por estado, pone primero lo que tiene diferencias y marca «Coincide»", async () => {
    m.paraVerificar.mockResolvedValue([
      partido(1),
      partido(2, { verificacion: { estado: "CON_DIFERENCIAS", nota: "Gol del #9", por: "ana", en: null } }),
      partido(3, { estado: "EN_CURSO", acta_reabierta: true }),
    ]);
    const user = userEvent.setup();
    pagina();
    const items = await screen.findAllByRole("listitem");
    expect(items[0]).toHaveTextContent("No coincide: Gol del #9");
    expect(items[1]).toHaveTextContent("Seguir corrigiendo");
    expect(screen.getByRole("button", { name: /1\s*Pendiente/ })).toBeInTheDocument();

    await user.click(within(items[2]).getByRole("button", { name: /Coincide/ }));
    await waitFor(() => expect(m.verificar).toHaveBeenCalledWith(1, "VERIFICADA"));
  });

  it("«No coincide» pide qué está distinto", async () => {
    m.paraVerificar.mockResolvedValue([partido(1)]);
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "No coincide" }));
    await user.type(screen.getByLabelText("Qué no coincide"), "Falta una exclusión");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(m.verificar).toHaveBeenCalledWith(1, "CON_DIFERENCIAS", "Falta una exclusión"));
  });

  it("reabrir pide motivo y abre la planilla", async () => {
    m.paraVerificar.mockResolvedValue([partido(7)]);
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Reabrir y corregir" }));
    await user.type(screen.getByLabelText("Motivo"), "Gol mal asignado");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reabrir y corregir" }));
    await waitFor(() => expect(m.reabrir).toHaveBeenCalledWith(7, "Gol mal asignado"));
    expect(await screen.findByText("Planilla abierta")).toBeInTheDocument();
  });

  it("el organizador verifica pero no reabre", async () => {
    m.role = "ORGANIZADOR";
    m.paraVerificar.mockResolvedValue([partido(1)]);
    pagina();
    expect(await screen.findByRole("button", { name: /Coincide/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reabrir y corregir" })).not.toBeInTheDocument();
    m.role = "ESTADISTICAS";
  });
});
