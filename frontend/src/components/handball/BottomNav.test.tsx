import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { BottomNav } from "./BottomNav";

const barra = (ruta = "/") =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <BottomNav />
    </MemoryRouter>,
  );

describe("BottomNav", () => {
  it("Transmisiones está en la barra, sin entrar a «Más»", () => {
    barra();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(within(nav).getByRole("link", { name: /Transmisiones/ })).toHaveAttribute(
      "href",
      "/transmisiones",
    );
    expect(within(nav).queryByRole("link", { name: /Goleadores/ })).not.toBeInTheDocument();
  });

  it("Goleadores queda dentro de «Más»", async () => {
    const user = userEvent.setup();
    barra();
    await user.click(screen.getByRole("button", { name: /Más/ }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /Goleadores/ })).toHaveAttribute(
      "href",
      "/goleadores",
    );
  });

  it("en Goleadores se resalta «Más», para que la barra no quede sin destino activo", () => {
    barra("/goleadores");
    expect(screen.getByRole("button", { name: /Más/ })).toHaveClass("text-gold");
  });

  it("«Más» tiene el reglamento del torneo (PDF en otra pestaña)", async () => {
    const user = userEvent.setup();
    barra();
    await user.click(screen.getByRole("button", { name: /Más/ }));
    const link = within(screen.getByRole("menu")).getByRole("menuitem", { name: /Reglamento del torneo/ });
    expect(link).toHaveAttribute("href", "/reglamento-medellin-handball-cup-2026.pdf");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
