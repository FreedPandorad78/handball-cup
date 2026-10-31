import { describe, expect, it, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Alert, type AlertState } from "./Alert";

afterEach(() => {
  vi.useRealTimers();
});

/** Página mínima: un aviso de éxito y un campo que re-renderiza al escribir. */
function Pagina({ onTecla }: { onTecla: (fn: (t: string) => void) => void }) {
  const [alert, setAlert] = useState<AlertState | null>({
    tone: "success",
    message: "Guardado.",
  });
  const [texto, setTexto] = useState("");
  onTecla(setTexto);
  return (
    <>
      {/* Flecha nueva en cada render, como en las páginas del admin. */}
      <Alert alert={alert} onDismiss={() => setAlert(null)} />
      <span>{texto}</span>
    </>
  );
}

describe("Alert", () => {
  it("el aviso de éxito se cierra solo aunque la página se re-renderice", () => {
    vi.useFakeTimers();
    let escribir: (t: string) => void = () => {};
    render(<Pagina onTecla={(fn) => (escribir = fn)} />);
    expect(screen.getByText("Guardado.")).toBeInTheDocument();

    // Alguien escribe una tecla por segundo durante 4 s.
    for (let i = 1; i <= 4; i++) {
      act(() => {
        vi.advanceTimersByTime(1000);
        escribir("a".repeat(i));
      });
    }
    expect(screen.queryByText("Guardado.")).not.toBeInTheDocument();
  });

  it("los errores no se cierran solos y se anuncian como alerta", () => {
    vi.useFakeTimers();
    render(
      <Alert alert={{ tone: "error", message: "Falló." }} onDismiss={() => {}} />,
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Falló.");
  });
});
