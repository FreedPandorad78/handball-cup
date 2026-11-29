import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { GuiaEntrenadorPage } from "./GuiaEntrenadorPage";
import { REGLAS_POR_DEFECTO } from "../../lib/reglas";
const { max_jugadores: MAX_JUGADORES, min_jugadores: MIN_JUGADORES } = REGLAS_POR_DEFECTO;

const pagina = () =>
  render(
    <MemoryRouter>
      <GuiaEntrenadorPage />
    </MemoryRouter>,
  );

describe("GuiaEntrenadorPage", () => {
  it("usa las mismas cifras que el formulario", () => {
    pagina();
    expect(screen.getByText(`Entre ${MIN_JUGADORES} y ${MAX_JUGADORES} jugadores`, { exact: false })).toBeInTheDocument();
  });

  it("explica los cinco pasos y los cuatro estados", () => {
    pagina();
    for (const paso of ["Crea tu cuenta", "Crea el equipo", "Agrega a los jugadores", "Agrega al cuerpo técnico", "Revisa y envía"]) {
      expect(screen.getByRole("heading", { name: paso })).toBeInTheDocument();
    }
    for (const estado of ["Sin enviar", "En revisión", "Hay que corregir algo", "Aprobada"]) {
      expect(screen.getAllByText(estado).length).toBeGreaterThan(0);
    }
  });

  it("lleva a inscribirse y a entrar", () => {
    pagina();
    expect(screen.getAllByRole("link", { name: "Inscribir mi equipo" })[0]).toHaveAttribute("href", "/inscripcion");
    expect(screen.getByRole("link", { name: "Ya tengo cuenta: entrar" })).toHaveAttribute("href", "/staff/login");
  });

  it("las preguntas frecuentes se abren al tocarlas", async () => {
    const user = userEvent.setup();
    pagina();
    const pregunta = screen.getByRole("button", { name: "Olvidé mi contraseña" });
    expect(pregunta).toHaveAttribute("aria-expanded", "false");
    await user.click(pregunta);
    expect(within(pregunta.parentElement!).getByText(/te ponen una nueva/)).toBeInTheDocument();
  });
});
