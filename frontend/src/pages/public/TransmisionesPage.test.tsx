import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Transmision } from "../../api/types";

const api = vi.hoisted(() => ({ lista: [] as Transmision[] }));
vi.mock("../../api/transmisionesApi", () => ({
  transmisionesApi: { list: vi.fn(async () => api.lista) },
}));

import { TransmisionesPage } from "./TransmisionesPage";

const t = (id: number, titulo: string, en_vivo: boolean): Transmision => ({
  id,
  titulo,
  youtube_id: `video${id}abcd`.slice(0, 11),
  url: "",
  en_vivo,
  created_at: null,
});

const pagina = () =>
  render(
    <MemoryRouter>
      <TransmisionesPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  api.lista = [];
});

describe("TransmisionesPage", () => {
  it("pone arriba lo que está en vivo y debajo los videos", async () => {
    api.lista = [t(1, "Final Infantil", true), t(2, "Resumen 2023", false)];
    pagina();
    expect(await screen.findByRole("heading", { name: "En vivo ahora" })).toBeInTheDocument();
    const reproductores = screen.getAllByTitle(/Final Infantil|Resumen 2023/);
    expect(reproductores.map((r) => r.getAttribute("title"))).toEqual([
      "Final Infantil",
      "Resumen 2023",
    ]);
    expect(reproductores[0]).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/video1abcd",
    );
  });

  it("sin transmisiones avisa que vienen pronto, sin sección en vivo", async () => {
    pagina();
    expect(await screen.findByText("Pronto, las transmisiones")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "En vivo ahora" })).not.toBeInTheDocument();
  });

  it("muestra siempre los dos coliseos: el que está en vivo con su video, el otro con aviso", async () => {
    api.lista = [t(3, "Coliseo Principal", true), t(4, "Coliseo Alterno", false)];
    pagina();
    expect(await screen.findByRole("heading", { name: "En vivo por cancha" })).toBeInTheDocument();
    expect(screen.getByTitle("Coliseo Principal")).toBeInTheDocument();
    expect(screen.queryByTitle("Coliseo Alterno")).not.toBeInTheDocument();
    expect(screen.getByText("Coliseo Alterno")).toBeInTheDocument();
    expect(screen.getByText("Sin transmisión en este momento")).toBeInTheDocument();
    // No se repiten en «En vivo ahora» ni en los videos.
    expect(screen.queryByRole("heading", { name: "En vivo ahora" })).not.toBeInTheDocument();
  });
});
