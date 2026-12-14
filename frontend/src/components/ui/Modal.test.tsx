import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Modal } from "./Modal";

function ConFormulario({ onClose = () => {} }: { onClose?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button onClick={() => setAbierto(true)}>Abrir</button>
      <Modal
        open={abierto}
        title="Nuevo partido"
        onClose={() => {
          onClose();
          setAbierto(false);
        }}
      >
        <input aria-label="Cancha" />
        <button>Guardar</button>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("se anuncia con su título y lleva el foco al primer campo", async () => {
    const user = userEvent.setup();
    render(<ConFormulario />);
    await user.click(screen.getByText("Abrir"));
    expect(screen.getByRole("dialog", { name: "Nuevo partido" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cancha")).toHaveFocus();
  });

  it("al cerrar, el foco vuelve al botón que la abrió", async () => {
    const user = userEvent.setup();
    render(<ConFormulario />);
    await user.click(screen.getByText("Abrir"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Abrir")).toHaveFocus();
  });

  it("Tab da la vuelta dentro de la ventana", async () => {
    const user = userEvent.setup();
    render(<ConFormulario />);
    await user.click(screen.getByText("Abrir"));
    // Orden: Cerrar (×), Cancha, Guardar. El foco arranca en Cancha.
    await user.tab();
    expect(screen.getByText("Guardar")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Cerrar")).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText("Guardar")).toHaveFocus();
  });

  it("seleccionar texto y soltar fuera no la cierra; un clic en el fondo sí", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ConFormulario onClose={onClose} />);
    await user.click(screen.getByText("Abrir"));
    const fondo = screen.getByRole("dialog").parentElement!;

    fireEvent.mouseDown(screen.getByLabelText("Cancha"));
    fireEvent.click(fondo);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(fondo);
    fireEvent.click(fondo);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("con dos ventanas, Escape cierra solo la de arriba", async () => {
    const cerrarAbajo = vi.fn();
    const cerrarArriba = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Modal open title="Formulario" onClose={cerrarAbajo}>
          <input aria-label="Nombre" />
        </Modal>
        <Modal open title="Confirmar" onClose={cerrarArriba}>
          <p>¿Seguro?</p>
        </Modal>
      </>,
    );
    await user.keyboard("{Escape}");
    expect(cerrarArriba).toHaveBeenCalledTimes(1);
    expect(cerrarAbajo).not.toHaveBeenCalled();
  });

  it("una confirmación sin campos deja el foco en la ventana, no en el botón de borrar", () => {
    render(
      <Modal open title="Eliminar partido" onClose={() => {}}>
        <button>Cancelar</button>
        <button>Eliminar</button>
      </Modal>,
    );
    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it("mientras está abierta el fondo no se desliza, y al cerrar vuelve a su lugar", async () => {
    const user = userEvent.setup();
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { value: 640, configurable: true });
    render(<ConFormulario />);
    await user.click(screen.getByText("Abrir"));
    expect(document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-640px");
    await user.keyboard("{Escape}");
    expect(document.body.style.position).toBe("");
    expect(scroll).toHaveBeenCalledWith({ top: 640, left: 0, behavior: "instant" });
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    scroll.mockRestore();
  });
});
