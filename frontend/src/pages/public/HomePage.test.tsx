import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: m.list } }));
vi.mock("../../api/estadisticasApi", () => ({
  estadisticasApi: {
    posiciones: vi.fn().mockResolvedValue([]),
    goleadores: vi.fn().mockResolvedValue([]),
    resumen: vi.fn().mockResolvedValue({
      categorias: ["CADETE_MASCULINO", "INFANTIL_MASCULINO"],
      equipos: 10, partidos_jugados: 0, goles: 0, fecha_inicio: "2026-12-16", fecha_fin: "2026-12-19",
    }),
  },
}));
vi.mock("../../api/galeriaApi", () => ({ galeriaApi: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock("../../components/ui/Reveal", () => ({
  Reveal: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}));
vi.mock("../../components/handball/InstalarApp", () => ({ InstalarApp: () => null }));
vi.mock("../../components/inscripcion/InvitacionInscripcion", () => ({ InvitacionInscripcion: () => null }));

import { HomePage } from "./HomePage";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const semi = {
  id: 57, fecha: "2026-12-18", hora: "14:00", cancha: "Coliseo Principal", categoria: "INFANTIL_MASCULINO",
  grupo: "FF", fase: "SEMIFINAL", estado: "PROGRAMADO", equipo_local_id: 8, equipo_visitante_id: 23,
  equipo_local: eq(8, "Corazonista A"), equipo_visitante: eq(23, "Leones San Gil"),
  marcador_visible: false, goles_local: null, goles_visitante: null, mvp: null,
};

describe("HomePage · Fase final", () => {
  it("abre en la categoría del próximo partido de fase final y deja cambiar", async () => {
    m.list.mockImplementation(async (f: { grupo?: string }) => (f.grupo === "FF" ? [semi] : []));
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    const llave = await screen.findByRole("region", { name: "Llave de la fase final" });
    expect(within(llave).getByText("Infantil Masculino")).toBeInTheDocument();
    expect(within(llave).getByText("Corazonista A")).toBeInTheDocument();
    expect(m.list).toHaveBeenCalledWith({ grupo: "FF" });

    fireEvent.click(screen.getByRole("button", { name: "Cadete Masculino" }));
    const otra = screen.getByRole("region", { name: "Llave de la fase final" });
    expect(within(otra).getByText("1.º del grupo")).toBeInTheDocument();
  });
});
