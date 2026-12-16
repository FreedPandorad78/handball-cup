import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Rol } from "../api/authApi";

const sesion = vi.hoisted(() => ({ role: null as Rol | null }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ isAuthenticated: sesion.role !== null, role: sesion.role }),
}));

import { PublicLayout } from "./PublicLayout";

const boton = (rol: Rol | null) => {
  sesion.role = rol;
  const vista = render(<MemoryRouter><PublicLayout /></MemoryRouter>);
  return vista;
};

describe("PublicLayout · botón para entrar", () => {
  it("sin sesión dice «Entrar» (los entrenadores no se sentían «staff»)", () => {
    boton(null);
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/staff/login");
    expect(screen.queryByText("Ingreso staff")).not.toBeInTheDocument();
  });

  it.each([
    ["DELEGADO", "Mis equipos", "/entrenador"],
    ["PLANILLERO", "Ir a la planilla", "/staff/planilla"],
    ["ESTADISTICAS", "Ir a verificación", "/reportes/verificacion"],
    ["ORGANIZADOR", "Ir al panel", "/admin/dashboard"],
  ] as const)("con sesión de %s lleva a su panel", (rol, texto, href) => {
    boton(rol);
    expect(screen.getAllByRole("link", { name: texto })[0]).toHaveAttribute("href", href);
  });
});
