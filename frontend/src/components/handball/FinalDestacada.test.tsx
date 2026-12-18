import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FinalDestacada } from "./FinalDestacada";

describe("FinalDestacada", () => {
  it("antes de jugarse anuncia la gran final", () => {
    render(<FinalDestacada categoria="Cadete Masculino" />);
    expect(screen.getByText("GRAN FINAL")).toBeInTheDocument();
    expect(screen.queryByText(/Campeón/)).not.toBeInTheDocument();
  });

  it("terminada presenta al campeón", () => {
    const campeon = { id: 1, nombre: "Corazonista A", color: "#123456", logo_url: null } as never;
    render(<FinalDestacada categoria="Cadete Masculino" campeon={campeon} />);
    expect(screen.getByText("Corazonista A")).toBeInTheDocument();
    expect(screen.getByText(/Campeón · Cadete Masculino/)).toBeInTheDocument();
  });
});
