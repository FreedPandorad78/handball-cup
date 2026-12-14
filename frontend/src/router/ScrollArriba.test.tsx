import { act, render } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollArriba } from "./ScrollArriba";

let navegar: ReturnType<typeof useNavigate>;
function Capturar() {
  navegar = useNavigate();
  return null;
}

function montar() {
  render(
    <MemoryRouter initialEntries={["/fixture"]}>
      <ScrollArriba />
      <Capturar />
    </MemoryRouter>,
  );
}

describe("ScrollArriba", () => {
  afterEach(() => vi.restoreAllMocks());

  it("al pasar a otro apartado sube al comienzo", () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    montar();
    scroll.mockClear();
    act(() => navegar("/equipos"));
    expect(scroll).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
  });

  it("con «atrás» no lo toca (vuelve a donde estaba)", () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    montar();
    act(() => navegar("/equipos"));
    scroll.mockClear();
    act(() => navegar(-1));
    expect(scroll).not.toHaveBeenCalled();
  });

  it("si solo cambia la consulta (?filtro) no sube", () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    montar();
    scroll.mockClear();
    act(() => navegar("/fixture?categoria=CADETE_FEMENINO"));
    expect(scroll).not.toHaveBeenCalled();
  });
});
