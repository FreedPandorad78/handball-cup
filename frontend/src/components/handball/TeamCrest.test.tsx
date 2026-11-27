import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { TeamCrest } from "./TeamCrest";

describe("TeamCrest", () => {
  it("las iniciales del escudo no las toca el traductor (eran siglas vueltas palabras)", () => {
    const { container } = render(<TeamCrest nombre="Juventud Valle" />);
    expect(container.firstElementChild).toHaveAttribute("translate", "no");
  });
});
