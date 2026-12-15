import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MvpDestacado } from "./MvpDestacado";
import type { EquipoDetalle, MvpPartido } from "../../api/types";

const equipo: EquipoDetalle = { id: 1, nombre: "Dynamo", logo_url: null, color: "#c00", plantel: [] };
const mvp = (over: Partial<MvpPartido> = {}): MvpPartido => ({
  jugador_id: 5,
  nombre: "Sara Gómez",
  numero_camiseta: 10,
  foto_url: null,
  equipo_id: 1,
  equipo_lado: "local",
  goles: 7,
  ...over,
});

describe("MvpDestacado", () => {
  it("muestra el nombre, el equipo, el dorsal y los goles", () => {
    render(<MvpDestacado mvp={mvp()} equipo={equipo} />);
    expect(screen.getByRole("region", { name: /MVP del partido: Sara Gómez, de Dynamo/ })).toBeInTheDocument();
    expect(screen.getByText("Sara Gómez")).toHaveAttribute("translate", "no");
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("7 goles")).toBeInTheDocument();
    expect(screen.getByText("Jugador más valioso")).toBeInTheDocument();
  });

  it("en categorías femeninas dice «Jugadora más valiosa»", () => {
    render(<MvpDestacado mvp={mvp()} equipo={equipo} femenina />);
    expect(screen.getByText("Jugadora más valiosa")).toBeInTheDocument();
  });

  it("sin goles no pone «0 goles»; con foto la usa en lugar del dorsal", () => {
    const { container } = render(
      <MvpDestacado mvp={mvp({ goles: 0, foto_url: "https://x/f.jpg" })} equipo={equipo} />,
    );
    expect(screen.queryByText(/goles?$/)).not.toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", "https://x/f.jpg");
    expect(screen.getByText("#10")).toBeInTheDocument();
  });
});
