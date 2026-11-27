import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => ({ get: vi.fn(), guardar: vi.fn(), recargar: vi.fn() }));
vi.mock("../../api/sitioApi", () => ({ sitioApi: { get: m.get, guardar: m.guardar } }));
vi.mock("../../context/SitioContext", () => ({ useSitio: () => ({ recargar: m.recargar }) }));

import { DatosTorneoPage } from "./DatosTorneoPage";

const datos = {
  whatsapp: null, email: "viejo@torneo.co", ubicacion: null, youtube: null, instagram: null, facebook: null,
  tiktok: null, twitter: null, responsable_nombre: null, responsable_nit: null, responsable_domicilio: null,
  plazo_borrado: null,
};

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.get.mockResolvedValue(datos);
  m.guardar.mockResolvedValue(datos);
});

describe("DatosTorneoPage", () => {
  it("guarda solo lo que cambió y lo aplica en la página", async () => {
    const user = userEvent.setup();
    render(<DatosTorneoPage />);
    expect(await screen.findByDisplayValue("viejo@torneo.co")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sin cambios" })).toBeDisabled();
    await user.type(screen.getByLabelText("WhatsApp de ayuda"), "+57 300 111 2233");
    await user.type(screen.getByLabelText("NIT"), "900.123.456-7");
    await user.clear(screen.getByLabelText("Correo de la organización"));
    await user.click(screen.getByRole("button", { name: "Guardar cambios (3)" }));
    await waitFor(() =>
      expect(m.guardar).toHaveBeenCalledWith({ whatsapp: "+57 300 111 2233", responsable_nit: "900.123.456-7", email: null }),
    );
    expect(m.recargar).toHaveBeenCalled();
    expect(await screen.findByText("Guardado. Ya se ve en la página.")).toBeInTheDocument();
  });

  it("muestra el error del campo que no sirve", async () => {
    m.guardar.mockRejectedValue({ isAxiosError: true, response: { status: 422, data: { error: { message: "Datos inválidos", details: { whatsapp: "Escribe el número con + y el indicativo del país" } } } } });
    const user = userEvent.setup();
    render(<DatosTorneoPage />);
    await user.type(await screen.findByLabelText("WhatsApp de ayuda"), "3001112233");
    await user.click(screen.getByRole("button", { name: "Guardar cambios (1)" }));
    expect((await screen.findAllByText(/con \+ y el indicativo del país/)).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("WhatsApp de ayuda")).toHaveAttribute("aria-invalid", "true");
  });
});
