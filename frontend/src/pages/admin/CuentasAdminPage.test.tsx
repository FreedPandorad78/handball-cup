import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Usuario } from "../../api/usuariosApi";

const api = vi.hoisted(() => ({
  cuentas: [] as Usuario[],
  create: vi.fn(),
  update: vi.fn(),
  entrenadores: vi.fn(),
}));

vi.mock("../../api/usuariosApi", () => ({
  usuariosApi: {
    list: vi.fn(async () => api.cuentas),
    create: api.create,
    update: api.update,
    remove: vi.fn(),
  },
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: { entrenadores: api.entrenadores },
}));

import { CuentasAdminPage } from "./CuentasAdminPage";

const cuenta = (over: Partial<Usuario>): Usuario => ({
  id: 1,
  nombre: "Ana Pérez",
  username: "ana",
  rol: "ORGANIZADOR",
  activo: true,
  created_at: null,
  updated_at: null,
  ...over,
});

beforeEach(() => {
  api.cuentas = [];
  api.create.mockReset();
  api.update.mockReset();
  api.entrenadores.mockReset();
  api.entrenadores.mockResolvedValue([]);
});

describe("CuentasAdminPage", () => {
  it("agrupa las cuentas por rol", async () => {
    api.cuentas = [
      cuenta({ id: 1, nombre: "Ana Pérez", rol: "ORGANIZADOR" }),
      cuenta({ id: 2, nombre: "Profe Luis", username: "luis", rol: "DELEGADO", activo: false }),
    ];
    render(<CuentasAdminPage />);
    const organizadores = await screen.findByRole("region", { name: "Organizador · 1" });
    expect(within(organizadores).getByText("Ana Pérez")).toBeInTheDocument();
    const entrenadores = screen.getByRole("region", { name: "Entrenador · 1" });
    expect(within(entrenadores).getByText("Profe Luis")).toBeInTheDocument();
    expect(within(entrenadores).getByText("Inactiva")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Estadísticas/ })).not.toBeInTheDocument();
  });

  it("crea una cuenta de entrenador con los datos del formulario", async () => {
    api.create.mockResolvedValue(cuenta({ rol: "DELEGADO" }));
    const user = userEvent.setup();
    render(<CuentasAdminPage />);
    await user.click(await screen.findByRole("button", { name: "+ Nueva cuenta" }));
    const dialogo = screen.getByRole("dialog", { name: "Nueva cuenta" });

    await user.type(within(dialogo).getByLabelText("Nombre"), "Profe Luis");
    await user.type(within(dialogo).getByLabelText(/Usuario/), "  Luis ");
    await user.selectOptions(within(dialogo).getByLabelText("Rol"), "DELEGADO");
    expect(within(dialogo).getByText(/Inscribe a sus jugadores/)).toBeInTheDocument();
    await user.type(within(dialogo).getByLabelText(/Contraseña/), "clave-segura-1");
    await user.click(within(dialogo).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create).toHaveBeenCalledWith({
      nombre: "Profe Luis",
      username: "Luis",
      rol: "DELEGADO",
      password: "clave-segura-1",
      activo: true,
    });
    expect(await screen.findByText(/Entrega el usuario «luis»/)).toBeInTheDocument();
  });

  it("al editar sin escribir contraseña no la envía", async () => {
    api.cuentas = [cuenta({})];
    api.update.mockResolvedValue(cuenta({ nombre: "Ana María" }));
    const user = userEvent.setup();
    render(<CuentasAdminPage />);
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar cuenta" });
    const nombre = within(dialogo).getByLabelText("Nombre");
    await user.clear(nombre);
    await user.type(nombre, "Ana María");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0][1]).not.toHaveProperty("password");
    expect(api.update.mock.calls[0][1]).toMatchObject({ nombre: "Ana María", rol: "ORGANIZADOR" });
  });

  it("muestra el WhatsApp y los equipos inscritos de cada entrenador", async () => {
    api.cuentas = [
      cuenta({ id: 2, nombre: "Profe Luis", username: "luis@gmail.com", rol: "DELEGADO" }),
      cuenta({ id: 3, nombre: "Coach Ana", username: "ana@gmail.com", rol: "DELEGADO" }),
    ];
    api.entrenadores.mockResolvedValue([
      { id: 2, nombre: "Profe Luis", correo: "luis@gmail.com", telefono: "+58 412 1234567", activo: true, total_inscripciones: 2 },
      { id: 3, nombre: "Coach Ana", correo: "ana@gmail.com", telefono: null, activo: true, total_inscripciones: 0 },
    ]);
    render(<CuentasAdminPage />);
    const whatsapp = await screen.findByRole("link", { name: "+58 412 1234567" });
    expect(whatsapp).toHaveAttribute("href", "https://wa.me/584121234567");
    expect(screen.getByText("2 equipos inscritos")).toBeInTheDocument();
    expect(screen.getByText("Sin equipos inscritos todavía")).toBeInTheDocument();
  });

  it("si no puede traer esos datos, igual muestra las cuentas", async () => {
    api.cuentas = [cuenta({ id: 2, nombre: "Profe Luis", rol: "DELEGADO" })];
    api.entrenadores.mockRejectedValue(new Error("caído"));
    render(<CuentasAdminPage />);
    expect(await screen.findByText("Profe Luis")).toBeInTheDocument();
    expect(screen.queryByText(/equipos inscritos/)).not.toBeInTheDocument();
  });
});
