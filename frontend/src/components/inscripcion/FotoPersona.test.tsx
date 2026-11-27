import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Persona } from "../../api/inscripcionesApi";

const m = vi.hoisted(() => ({ revisar: vi.fn(), subir: vi.fn(), preparar: vi.fn() }));
vi.mock("../../lib/revisarFoto", () => ({ revisarFoto: m.revisar }));
vi.mock("../../lib/comprimirFoto", () => ({ FotoInvalida: class extends Error {}, prepararFoto: m.preparar }));
vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: { subirFoto: m.subir, verFoto: vi.fn(async () => new Blob()) },
}));

import { FotoPersona } from "./FotoPersona";

const persona = {
  id: 3, inscripcion_id: 1, tipo: "JUGADOR", nombre: "Ana Ruiz", numero_camiseta: null, tipo_documento: "TI",
  numero_documento: "1020304", fecha_nacimiento: "2011-05-20", edad: 15, tiene_foto_cara: false,
  tiene_foto_documento: false, observacion: null, created_at: null, updated_at: null,
} as Persona;

const archivo = () => new File(["x"], "cara.jpg", { type: "image/jpeg" });

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.preparar.mockImplementation(async (f: File) => f);
  m.subir.mockResolvedValue({ ...persona, tiene_foto_cara: true });
  URL.createObjectURL = vi.fn(() => "blob:vista");
  URL.revokeObjectURL = vi.fn();
});

function app(onSubida = vi.fn()) {
  render(<FotoPersona inscripcionId={1} persona={persona} tipo="cara" editable onSubida={onSubida} />);
  return onSubida;
}

describe("FotoPersona con revisión automática", () => {
  it("una foto sin avisos se sube directo", async () => {
    m.revisar.mockResolvedValue([]);
    const onSubida = app();
    await userEvent.setup().upload(screen.getByLabelText(/Tomar o elegir foto de la cara/), archivo());
    expect(m.subir).toHaveBeenCalled();
    expect(onSubida).toHaveBeenCalled();
  });

  it("con avisos espera: «Usar esta igual» la sube", async () => {
    m.revisar.mockResolvedValue(["La foto se ve borrosa. Quédate quieto y tómala de nuevo."]);
    const user = userEvent.setup();
    const onSubida = app();
    await user.upload(screen.getByLabelText(/Tomar o elegir foto de la cara/), archivo());
    expect(await screen.findByText(/se ve borrosa/)).toBeInTheDocument();
    expect(m.subir).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Usar esta igual" }));
    expect(m.subir).toHaveBeenCalledTimes(1);
    expect(onSubida).toHaveBeenCalled();
    expect(screen.queryByText(/se ve borrosa/)).not.toBeInTheDocument();
  });

  it("«Tomar otra» descarta la foto sin subirla", async () => {
    m.revisar.mockResolvedValue(["No se ve una cara en la foto."]);
    const user = userEvent.setup();
    app();
    await user.upload(screen.getByLabelText(/Tomar o elegir foto de la cara/), archivo());
    await user.click(await screen.findByRole("button", { name: /Tomar otra/ }));
    expect(screen.queryByText(/No se ve una cara/)).not.toBeInTheDocument();
    expect(m.subir).not.toHaveBeenCalled();
  });
});
