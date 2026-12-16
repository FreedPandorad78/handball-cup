import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Transmision } from "../../api/types";

const t = (over: Partial<Transmision>): Transmision => ({
  id: 1,
  titulo: "Colboy vs Colegio Alemán",
  youtube_id: "u3lc4-hHX4A",
  url: "https://www.youtube.com/watch?v=u3lc4-hHX4A",
  en_vivo: false,
  created_at: null,
  ...over,
});

const api = vi.hoisted(() => ({
  lista: [] as Transmision[],
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../../api/transmisionesApi", () => ({
  transmisionesApi: {
    list: vi.fn(async () => api.lista),
    create: api.create,
    update: api.update,
    remove: vi.fn(),
  },
}));

import { TransmisionesAdminPage } from "./TransmisionesAdminPage";

beforeEach(() => {
  api.lista = [];
  api.create.mockReset().mockImplementation(async (input) => t({ ...input, id: 9 }));
  api.update.mockReset().mockImplementation(async (id, input) => t({ id, ...input }));
});

describe("TransmisionesAdminPage", () => {
  it("crea una transmisión marcada en vivo por defecto", async () => {
    const user = userEvent.setup();
    render(<TransmisionesAdminPage />);
    await user.click((await screen.findAllByRole("button", { name: "+ Nueva transmisión" }))[0]);

    const dialogo = screen.getByRole("dialog", { name: "Nueva transmisión" });
    await user.type(within(dialogo).getByLabelText("Título"), "Final Infantil");
    await user.type(
      within(dialogo).getByLabelText("Link de YouTube"),
      "https://youtube.com/live/u3lc4-hHX4A",
    );
    expect(within(dialogo).getByRole("checkbox")).toBeChecked();
    await user.click(within(dialogo).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create).toHaveBeenCalledWith({
      titulo: "Final Infantil",
      url: "https://youtube.com/live/u3lc4-hHX4A",
      en_vivo: true,
    });
    expect(await screen.findByText(/Ya aparece EN VIVO/)).toBeInTheDocument();
  });

  it("«Terminar» quita el en vivo y «Poner en vivo» lo vuelve a poner", async () => {
    api.lista = [t({ id: 1, en_vivo: true }), t({ id: 2, titulo: "Resumen 2023" })];
    const user = userEvent.setup();
    render(<TransmisionesAdminPage />);

    await user.click(await screen.findByRole("button", { name: "Terminar" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith(1, { en_vivo: false }));

    await user.click(screen.getByRole("button", { name: "Poner en vivo" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith(2, { en_vivo: true }));
  });

  it("cada coliseo tiene su casilla fija: la primera vez la crea, después le cambia el link", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<TransmisionesAdminPage />);
    const principal = (await screen.findByText("Coliseo Principal")).closest("div.space-y-3") as HTMLElement;
    await user.type(within(principal).getByLabelText("Link de YouTube"), "https://youtube.com/live/u3lc4-hHX4A");
    await user.click(within(principal).getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({
        titulo: "Coliseo Principal",
        url: "https://youtube.com/live/u3lc4-hHX4A",
        en_vivo: true,
      }),
    );
    unmount();

    api.lista = [t({ id: 5, titulo: "Coliseo Alterno", en_vivo: true }), t({ id: 6, titulo: "Resumen" })];
    render(<TransmisionesAdminPage />);
    const alterno = (await screen.findByText("Coliseo Alterno")).closest("div.space-y-3") as HTMLElement;
    await user.type(within(alterno).getByLabelText("Nuevo link de YouTube"), "https://youtu.be/abcdefghijk");
    await user.click(within(alterno).getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith(5, { url: "https://youtu.be/abcdefghijk", en_vivo: true }),
    );
    // El del coliseo no se repite en «Otros videos».
    expect(screen.getAllByText("Coliseo Alterno")).toHaveLength(1);
    expect(screen.getByText("Resumen")).toBeInTheDocument();
  });
});
