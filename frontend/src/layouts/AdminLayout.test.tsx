import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Rol } from "../api/authApi";

const sesion = vi.hoisted(() => ({ role: "ADMIN" as Rol }));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    username: "alguien",
    role: sesion.role,
    isAdmin: sesion.role === "ADMIN",
    logout: vi.fn(),
  }),
}));

import { AdminLayout } from "./AdminLayout";

const menu = () =>
  render(
    <MemoryRouter initialEntries={["/admin/dashboard"]}>
      <AdminLayout />
    </MemoryRouter>,
  );

describe("AdminLayout · menú según el rol", () => {
  it("el admin ve Planilleros y Cuentas", () => {
    sesion.role = "ADMIN";
    menu();
    expect(screen.getByRole("link", { name: "Planilleros" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cuentas" })).toBeInTheDocument();
    expect(screen.getByText(/alguien · Administrador/)).toBeInTheDocument();
    expect(screen.getByText("Administración")).toBeInTheDocument();
  });

  it("el organizador ve la gestión pero no el manejo de cuentas", () => {
    sesion.role = "ORGANIZADOR";
    menu();
    expect(screen.getByRole("link", { name: "Partidos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Planilla" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Planilleros" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Cuentas" })).not.toBeInTheDocument();
    expect(screen.getByText(/alguien · Organizador/)).toBeInTheDocument();
    expect(screen.getByText("Organización")).toBeInTheDocument();
    expect(screen.queryByText(/Panel Admin|Administración/)).not.toBeInTheDocument();
  });
});

describe("AdminLayout · Datos del torneo", () => {
  it("solo el admin ve «Datos del torneo»", () => {
    sesion.role = "ADMIN";
    const { unmount } = menu();
    expect(screen.getByRole("link", { name: "Datos del torneo" })).toHaveAttribute("href", "/admin/datos");
    unmount();
    sesion.role = "ORGANIZADOR";
    menu();
    expect(screen.queryByRole("link", { name: "Datos del torneo" })).not.toBeInTheDocument();
  });
});

describe("AdminLayout · Árbitros", () => {
  it("el organizador ve «Árbitros» en el menú", () => {
    sesion.role = "ORGANIZADOR";
    menu();
    expect(screen.getByRole("link", { name: "Árbitros" })).toHaveAttribute("href", "/admin/arbitros");
  });
});
