import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ErrorBoundary } from "./ErrorBoundary";
import { encolar, limpiarCola } from "../../lib/colaEnvios";

function Explota(): JSX.Element {
  throw new Error("boom de prueba");
}

beforeEach(() => {
  // React escribe el error en consola aunque el boundary lo capture: se
  // silencia para que la salida de los tests siga siendo legible.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  limpiarCola(1);
});

describe("ErrorBoundary", () => {
  it("muestra la pantalla de error en vez de dejar todo en blanco", () => {
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Algo se rompió")).toBeInTheDocument();
  });

  it("deja pasar a los hijos cuando no hay error", () => {
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <p>contenido normal</p>
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByText("contenido normal")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ofrece una salida al inicio que no depende del router", async () => {
    // Si lo que falló fue el propio router, un <Link> no llega a ninguna parte.
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    const salida = screen.getByRole("link", { name: /ir al inicio/i });
    expect(salida).toHaveAttribute("href", "/");
  });

  it("avisa al planillero que sus registros pendientes no se perdieron", () => {
    // Lo primero que piensa al ver un error es que perdió los goles.
    encolar(1, {
      id: "x",
      tipo: "EVENTO",
      payload: {
        partido_id: 1,
        equipo_id: 1,
        jugador_id: 1,
        tipo: "GOL",
        minuto: 3,
      },
    });

    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByText(/1 registro/)).toBeInTheDocument();
    expect(screen.getByText(/qued/i)).toBeInTheDocument();
  });

  it("no menciona pendientes cuando la cola está vacía", () => {
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.queryByText(/registros? sin confirmar/)).not.toBeInTheDocument();
  });

  it("se rearma al cambiar de ruta", async () => {
    const { rerender } = render(
      <MemoryRouter>
        <ErrorBoundary resetKey="/a">
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // Navegar a otra página debe recuperar la app sin recargar.
    rerender(
      <MemoryRouter>
        <ErrorBoundary resetKey="/b">
          <p>otra página</p>
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByText("otra página")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("el botón Reintentar vuelve a montar el contenido", async () => {
    let debeFallar = true;
    function Intermitente() {
      if (debeFallar) throw new Error("boom");
      return <p>ya funciona</p>;
    }

    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Intermitente />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();

    debeFallar = false;
    await userEvent.click(screen.getByRole("button", { name: /reintentar/i }));

    expect(screen.getByText("ya funciona")).toBeInTheDocument();
  });
});
