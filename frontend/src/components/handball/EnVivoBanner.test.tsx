import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Transmision } from "../../api/types";

const api = vi.hoisted(() => ({ lista: [] as Transmision[], falla: false }));

vi.mock("../../api/transmisionesApi", () => ({
  transmisionesApi: {
    list: vi.fn(async () => {
      if (api.falla) throw new Error("sin red");
      return api.lista;
    }),
  },
}));

import { transmisionesApi } from "../../api/transmisionesApi";
import { EnVivoBanner } from "./EnVivoBanner";

const t = (id: number, titulo: string, en_vivo: boolean): Transmision => ({
  id,
  titulo,
  youtube_id: "u3lc4-hHX4A",
  url: "https://www.youtube.com/watch?v=u3lc4-hHX4A",
  en_vivo,
  created_at: null,
});

const franja = (ruta = "/") =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <EnVivoBanner />
    </MemoryRouter>,
  );

beforeEach(() => {
  api.lista = [];
  api.falla = false;
  vi.mocked(transmisionesApi.list).mockClear();
});

describe("EnVivoBanner", () => {
  it("muestra la transmisión en vivo con enlace a Transmisiones", async () => {
    api.lista = [t(1, "Final Infantil", true), t(2, "Resumen 2023", false)];
    franja();
    const enlace = await screen.findByRole("link", { name: /En vivo.*Final Infantil/ });
    expect(enlace).toHaveAttribute("href", "/transmisiones");
  });

  it("con varias en vivo dice cuántas", async () => {
    api.lista = [t(1, "A", true), t(2, "B", true)];
    franja();
    expect(await screen.findByText("2 partidos transmitiéndose")).toBeInTheDocument();
  });

  it("no aparece si nada está en vivo, si la consulta falla, ni en Transmisiones", async () => {
    api.lista = [t(2, "Resumen 2023", false)];
    const { unmount } = franja();
    await waitFor(() => expect(transmisionesApi.list).toHaveBeenCalled());
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    unmount();

    api.falla = true;
    const otro = franja();
    await waitFor(() => expect(transmisionesApi.list).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    otro.unmount();

    api.falla = false;
    api.lista = [t(1, "Final Infantil", true)];
    franja("/transmisiones");
    await waitFor(() => expect(transmisionesApi.list).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
