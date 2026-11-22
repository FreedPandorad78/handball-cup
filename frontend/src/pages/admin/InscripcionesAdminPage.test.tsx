import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConfigInscripcion } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({
  config: null as unknown as ConfigInscripcion,
  guardarConfig: vi.fn(),
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    config: vi.fn(async () => api.config),
    list: vi.fn(async () => []),
    guardarConfig: api.guardarConfig,
  },
}));

import { InscripcionesAdminPage, mensajeInvitacion } from "./InscripcionesAdminPage";

beforeEach(() => {
  api.config = { abiertas: false, codigo: null, anio_edicion: null, updated_at: null };
  api.guardarConfig.mockReset();
});

describe("InscripcionesAdminPage", () => {
  it("abre las inscripciones guardando también el código escrito", async () => {
    api.guardarConfig.mockResolvedValue({ ...api.config, abiertas: true, codigo: "MHC2026" });
    const user = userEvent.setup();
    render(<InscripcionesAdminPage />);
    await user.type(await screen.findByLabelText("Código del torneo"), "MHC2026");
    await user.click(screen.getByRole("button", { name: "Abrir inscripciones" }));

    await waitFor(() => expect(api.guardarConfig).toHaveBeenCalledWith({ abiertas: true, codigo: "MHC2026" }));
    expect(await screen.findByText("🟢 Inscripciones abiertas")).toBeInTheDocument();
    // Ya abiertas, ofrece el mensaje listo para los entrenadores.
    expect(screen.getByText(/Crea tu cuenta con el código del torneo: MHC2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compartir por WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/?text="),
    );
  });

  it("sin código muestra el error del backend junto al campo", async () => {
    api.guardarConfig.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: { error: { message: "x", details: { codigo: "Define el código del torneo antes de abrir las inscripciones." } } },
      },
    });
    const user = userEvent.setup();
    render(<InscripcionesAdminPage />);
    await user.click(await screen.findByRole("button", { name: "Abrir inscripciones" }));
    expect(api.guardarConfig).toHaveBeenCalledWith({ abiertas: true, codigo: null });
    await waitFor(() => expect(screen.getByLabelText("Código del torneo")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("🔴 Inscripciones cerradas")).toBeInTheDocument();
  });

  it("el mensaje de invitación lleva el enlace y el código", () => {
    const m = mensajeInvitacion("https://x.co/inscripcion", "ABC1");
    expect(m).toContain("https://x.co/inscripcion");
    expect(m).toContain("ABC1");
  });
});
