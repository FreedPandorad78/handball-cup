import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { SiteFooter } from "./SiteFooter";
import { APOYOS } from "../../lib/apoyos";

describe("SiteFooter · Con el apoyo de", () => {
  it("muestra todos los logos de los patrocinadores con su nombre", () => {
    render(<SiteFooter />);
    const franja = screen.getByRole("region", { name: "Con el apoyo de" });
    const logos = within(franja).getAllByRole("img");
    expect(logos).toHaveLength(APOYOS.length);
    for (const a of APOYOS) expect(within(franja).getByAltText(a.nombre)).toHaveAttribute("src", a.logo);
  });
});

describe("SiteFooter · reglamento", () => {
  it("enlaza el PDF del reglamento", () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: /Reglamento del torneo/ })).toHaveAttribute(
      "href",
      "/reglamento-medellin-handball-cup-2026.pdf",
    );
  });
});
