import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const api = vi.hoisted(() => ({
  abiertas: true,
  registro: vi.fn(),
  entrarConToken: vi.fn(),
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    estado: vi.fn(async () => ({ abiertas: api.abiertas, anio_edicion: 2026 })),
    registro: api.registro,
  },
}));

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ isAuthenticated: false, role: null, entrarConToken: api.entrarConToken }),
}));

import { InscripcionPage } from "./InscripcionPage";

function app() {
  return render(
    <MemoryRouter initialEntries={["/inscripcion"]}>
      <Routes>
        <Route path="/inscripcion" element={<InscripcionPage />} />
        <Route path="/entrenador" element={<p>MIS EQUIPOS</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function llenar(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Tu nombre completo"), "Luis Gómez");
  await user.type(screen.getByLabelText("Tu WhatsApp"), "+57 300 123 4567");
  await user.type(screen.getByLabelText(/Tu correo/), "luis@gmail.com");
  await user.type(screen.getByLabelText("Crea una contraseña"), "clave-segura");
  await user.type(screen.getByLabelText("Código del torneo"), "mhc2026");
}

beforeEach(() => {
  api.abiertas = true;
  api.registro.mockReset();
  api.entrarConToken.mockReset();
});

describe("InscripcionPage", () => {
  it("con las inscripciones cerradas no muestra el formulario", async () => {
    api.abiertas = false;
    app();
    expect(await screen.findByText("Las inscripciones están cerradas")).toBeInTheDocument();
    expect(screen.queryByLabelText("Código del torneo")).not.toBeInTheDocument();
  });

  it("exige aceptar la política antes de crear la cuenta", async () => {
    const user = userEvent.setup();
    app();
    await llenar(user);
    await user.click(screen.getByRole("button", { name: "Crear cuenta y empezar" }));
    expect(screen.getByText(/Debes aceptar la política/)).toBeInTheDocument();
    expect(api.registro).not.toHaveBeenCalled();
  });

  it("crea la cuenta, entra con el token y va a sus equipos", async () => {
    api.registro.mockResolvedValue({ access_token: "tok", token_type: "bearer", role: "DELEGADO" });
    api.entrarConToken.mockResolvedValue("DELEGADO");
    const user = userEvent.setup();
    app();
    await llenar(user);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Crear cuenta y empezar" }));

    expect(await screen.findByText("MIS EQUIPOS")).toBeInTheDocument();
    expect(api.registro).toHaveBeenCalledWith({
      nombre: "Luis Gómez",
      telefono: "+57 300 123 4567",
      correo: "luis@gmail.com",
      password: "clave-segura",
      codigo: "mhc2026",
      acepta_politica: true,
    });
    expect(api.entrarConToken).toHaveBeenCalledWith("tok");
  });

  it("muestra el error del código junto al campo", async () => {
    api.registro.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: { error: { message: "Datos inválidos", details: { codigo: "El código del torneo no es correcto." } } },
      },
    });
    const user = userEvent.setup();
    app();
    await llenar(user);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Crear cuenta y empezar" }));
    await waitFor(() => expect(screen.getAllByText("El código del torneo no es correcto.").length).toBeGreaterThan(0));
    expect(screen.getByLabelText("Código del torneo")).toHaveAttribute("aria-invalid", "true");
  });

  it("deja ver la contraseña", async () => {
    const user = userEvent.setup();
    app();
    const campo = await screen.findByLabelText("Crea una contraseña");
    expect(campo).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Ver" }));
    expect(campo).toHaveAttribute("type", "text");
  });
});
