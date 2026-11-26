import { describe, expect, it } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../components/ui/Button";
import { aguantarTraductor } from "./traductor";

/** Lo mismo que hace el traductor de Chrome: cambia cada texto por <font>. */
function traducir(raiz: Node) {
  const textos: Text[] = [];
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if ((w.currentNode as Text).data.trim()) textos.push(w.currentNode as Text);
  for (const t of textos) {
    const f1 = document.createElement("font");
    const f2 = document.createElement("font");
    f2.textContent = `[EN] ${t.data}`;
    f1.appendChild(f2);
    t.parentNode!.replaceChild(f1, t);
  }
}

function Formulario() {
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(true);
  return (
    <div>
      {aviso && "Revisa tus datos"} antes de seguir
      <Button loading={enviando} onClick={() => { setEnviando(true); setAviso(false); }}>
        Crear cuenta y empezar
      </Button>
    </div>
  );
}

describe("aguantarTraductor", () => {
  it("con la página traducida, poner el spinner y quitar textos no la tumba", async () => {
    aguantarTraductor();
    const user = userEvent.setup();
    const { container } = render(<Formulario />);
    traducir(container);
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toBeDisabled();
    expect(container.textContent).toContain("[EN] Crear cuenta y empezar");
  });

  it("fuera de ese caso, quitar e insertar funcionan como siempre", () => {
    aguantarTraductor();
    aguantarTraductor(); // dos veces no lo envuelve doble
    const padre = document.createElement("div");
    const a = document.createElement("span");
    const b = document.createElement("span");
    padre.appendChild(b);
    padre.insertBefore(a, b);
    expect([...padre.children]).toEqual([a, b]);
    padre.removeChild(a);
    expect([...padre.children]).toEqual([b]);
    expect(padre.removeChild(a)).toBe(a); // ya no estaba: no lanza
  });
});
