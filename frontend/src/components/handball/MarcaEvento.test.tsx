import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MarcaEvento, MinutosExclusionContext } from "./MarcaEvento";
import { minutosExclusion } from "../../lib/fases";

describe("MarcaEvento · exclusión", () => {
  it("sin partido, 2'", () => {
    const { container } = render(<MarcaEvento tipo="EXCLUSION_2MIN" />);
    expect(container).toHaveTextContent("2'");
  });

  it("en un partido de grupos, 1'; en la fase final, 2'", () => {
    const grupos = render(
      <MinutosExclusionContext.Provider value={minutosExclusion("GRUPOS")}>
        <MarcaEvento tipo="EXCLUSION_2MIN" />
      </MinutosExclusionContext.Provider>,
    );
    expect(grupos.container).toHaveTextContent("1'");
    const final = render(
      <MinutosExclusionContext.Provider value={minutosExclusion("FINAL")}>
        <MarcaEvento tipo="EXCLUSION_2MIN" />
      </MinutosExclusionContext.Provider>,
    );
    expect(final.container).toHaveTextContent("2'");
  });

  it("se pueden fijar los minutos a mano", () => {
    const { container } = render(
      <MinutosExclusionContext.Provider value={1}>
        <MarcaEvento tipo="EXCLUSION_2MIN" minutos={2} />
      </MinutosExclusionContext.Provider>,
    );
    expect(container).toHaveTextContent("2'");
  });
});
