import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AxiosError, AxiosHeaders } from "axios";
import type { ResultadoImportacion } from "../../api/importacionApi";

const resultado = (over: Partial<ResultadoImportacion> = {}): ResultadoImportacion => ({
  valido: true,
  importado: false,
  resumen: { equipos_nuevos: 2, equipos_existentes: 0, jugadores_nuevos: 25, jugadores_ya_cargados: 0 },
  equipos: [
    { nombre: "Club Itagüí", categoria: "CADETE_MASCULINO", grupo: "A", nuevo: true, jugadores_nuevos: 12 },
  ],
  errores: [],
  total_errores: 0,
  advertencias: [],
  ...over,
});

const api = vi.hoisted(() => ({ revisar: vi.fn(), confirmar: vi.fn(), descargarPlantilla: vi.fn() }));
vi.mock("../../api/importacionApi", () => ({ importacionApi: api }));

import { ImportarAdminPage } from "./ImportarAdminPage";

const pagina = () =>
  render(
    <MemoryRouter>
      <ImportarAdminPage />
    </MemoryRouter>,
  );

const archivo = new File(["x"], "nomina.xlsx", {
  type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
});

const subir = async (user: ReturnType<typeof userEvent.setup>) =>
  user.upload(screen.getByLabelText(/Elegir archivo/), archivo);

beforeEach(() => {
  api.revisar.mockReset();
  api.confirmar.mockReset();
});

describe("ImportarAdminPage", () => {
  it("revisa al elegir el archivo y confirma la carga", async () => {
    api.revisar.mockResolvedValue(resultado());
    api.confirmar.mockResolvedValue(resultado({ importado: true }));
    const user = userEvent.setup();
    pagina();

    await subir(user);
    expect(api.revisar).toHaveBeenCalledWith(archivo);
    expect(await screen.findByText("Revisa y confirma")).toBeInTheDocument();
    expect(screen.getByText("Club Itagüí")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirmar carga" }));
    await waitFor(() => expect(api.confirmar).toHaveBeenCalledWith(archivo));
    expect(
      await screen.findByText("¡Listo! Se cargaron 2 equipo(s) y 25 jugador(es)."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Revisa y confirma")).not.toBeInTheDocument();
  });

  it("con errores los lista por hoja y fila y no deja confirmar", async () => {
    api.revisar.mockResolvedValue(
      resultado({
        valido: false,
        errores: [{ hoja: "Jugadores", fila: 14, mensaje: "La camiseta 7 ya es de «Juan»." }],
        total_errores: 3,
      }),
    );
    const user = userEvent.setup();
    pagina();
    await subir(user);

    expect(await screen.findByText(/3 errores\. No se guardó nada\./)).toBeInTheDocument();
    expect(screen.getByText("Jugadores, fila 14:")).toBeInTheDocument();
    expect(screen.getByText(/…y 2 más/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar carga" })).not.toBeInTheDocument();
  });

  it("si todo ya estaba cargado lo dice en vez de ofrecer confirmar", async () => {
    api.revisar.mockResolvedValue(
      resultado({
        resumen: { equipos_nuevos: 0, equipos_existentes: 2, jugadores_nuevos: 0, jugadores_ya_cargados: 25 },
      }),
    );
    const user = userEvent.setup();
    pagina();
    await subir(user);
    expect(await screen.findByText(/ya estaba cargado/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar carga" })).not.toBeInTheDocument();
  });

  it("si al confirmar aparecen errores nuevos, los muestra", async () => {
    api.revisar.mockResolvedValue(resultado());
    const conErrores = resultado({
      valido: false,
      errores: [{ hoja: "Jugadores", fila: 3, mensaje: "Choque de camiseta." }],
      total_errores: 1,
    });
    api.confirmar.mockRejectedValue(
      new AxiosError("422", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 422,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { message: "El archivo tiene errores", details: conErrores } },
      }),
    );
    const user = userEvent.setup();
    pagina();
    await subir(user);
    await user.click(await screen.findByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Jugadores, fila 3:")).toBeInTheDocument();
  });
});
