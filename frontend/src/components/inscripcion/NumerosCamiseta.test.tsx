import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CamisetasEquipo } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({ camisetas: vi.fn(), guardarCamisetas: vi.fn() }));
vi.mock("../../api/inscripcionesApi", () => ({ inscripcionesApi: api }));

import { NumerosCamiseta, errorNumeros } from "./NumerosCamiseta";

const equipo = (over: Partial<CamisetasEquipo> = {}): CamisetasEquipo => ({
  equipo_id: 5,
  jugando_ahora: false,
  jugadores: [
    { id: 1, nombre: "Ana Ruiz", numero_camiseta: 7 },
    { id: 2, nombre: "Eva Gil", numero_camiseta: 9 },
    { id: 3, nombre: "Sol Paz", numero_camiseta: null },
  ],
  ...over,
});

beforeEach(() => {
  api.camisetas.mockReset();
  api.guardarCamisetas.mockReset();
});

describe("NumerosCamiseta", () => {
  it("guarda solo los números que cambiaron, también intercambios y vacíos", async () => {
    api.camisetas.mockResolvedValue(equipo());
    api.guardarCamisetas.mockResolvedValue(equipo({
      jugadores: [
        { id: 1, nombre: "Ana Ruiz", numero_camiseta: 9 },
        { id: 2, nombre: "Eva Gil", numero_camiseta: 7 },
        { id: 3, nombre: "Sol Paz", numero_camiseta: null },
      ],
    }));
    const user = userEvent.setup();
    render(<NumerosCamiseta inscripcionId={10} />);

    const ana = await screen.findByLabelText("Ana Ruiz");
    expect(screen.getByLabelText("Sol Paz")).toHaveValue(null);
    expect(screen.getByText("1 sin número todavía.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar números" })).toBeDisabled();

    await user.clear(ana);
    await user.type(ana, "9");
    await user.clear(screen.getByLabelText("Eva Gil"));
    await user.type(screen.getByLabelText("Eva Gil"), "7");
    await user.click(screen.getByRole("button", { name: "Guardar números" }));

    expect(api.guardarCamisetas).toHaveBeenCalledWith(10, [
      { id: 1, numero_camiseta: 9 },
      { id: 2, numero_camiseta: 7 },
    ]);
    expect(await screen.findByText("¡Listo! Números guardados.")).toBeInTheDocument();
    // Queda mostrando lo guardado: Ana con el 9 y nada pendiente.
    expect(screen.getByLabelText("Ana Ruiz")).toHaveValue(9);
    expect(screen.getByRole("button", { name: "Guardar números" })).toBeDisabled();
  });

  it("avisa el número repetido sin llamar al servidor", async () => {
    api.camisetas.mockResolvedValue(equipo());
    const user = userEvent.setup();
    render(<NumerosCamiseta inscripcionId={10} />);
    await user.type(await screen.findByLabelText("Sol Paz"), "7");
    await user.click(screen.getByRole("button", { name: "Guardar números" }));
    expect(screen.getByRole("alert")).toHaveTextContent("El número 7 está repetido: Ana Ruiz y Sol Paz.");
    expect(api.guardarCamisetas).not.toHaveBeenCalled();
  });

  it("con un partido en juego no deja cambiar", async () => {
    api.camisetas.mockResolvedValue(equipo({ jugando_ahora: true }));
    render(<NumerosCamiseta inscripcionId={10} />);
    expect(await screen.findByText(/está jugando ahora/)).toBeInTheDocument();
    expect(screen.getByLabelText("Ana Ruiz")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Guardar números" })).toBeDisabled();
  });
});

describe("errorNumeros", () => {
  const nombres = { 1: "Ana", 2: "Eva" };
  it("acepta vacíos y números distintos", () => {
    expect(errorNumeros({ 1: "", 2: "" }, nombres)).toBeNull();
    expect(errorNumeros({ 1: "7", 2: "9" }, nombres)).toBeNull();
  });
  it("rechaza fuera de rango", () => {
    expect(errorNumeros({ 1: "100" }, nombres)).toMatch(/de 1 a 99/);
    expect(errorNumeros({ 1: "0" }, nombres)).toMatch(/de 1 a 99/);
  });
});
