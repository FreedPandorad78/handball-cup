import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InstalarApp } from "./InstalarApp";
import { _reiniciar } from "../../lib/instalacion";

const UA_ORIGINAL = navigator.userAgent;

function ponerUA(ua: string) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
}

/** Simula el evento que Chrome dispara cuando la página es instalable. */
function chromeOfreceInstalar(outcome: "accepted" | "dismissed" = "accepted") {
  const e = new Event("beforeinstallprompt") as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  e.prompt = vi.fn(async () => {});
  e.userChoice = Promise.resolve({ outcome });
  act(() => {
    window.dispatchEvent(e);
  });
  return e;
}

afterEach(() => {
  act(() => _reiniciar());
  ponerUA(UA_ORIGINAL);
});

describe("InstalarApp", () => {
  it("no muestra nada si el navegador no ofrece instalar", () => {
    const { container } = render(<InstalarApp />);
    expect(container).toBeEmptyDOMElement();
  });

  it("aparece cuando Chrome lo permite y el botón abre el diálogo nativo", async () => {
    const user = userEvent.setup();
    render(<InstalarApp />);
    const e = chromeOfreceInstalar();
    await user.click(screen.getByRole("button", { name: "Instalar app" }));
    expect(e.prompt).toHaveBeenCalledTimes(1);
  });

  it("'Ahora no' lo esconde y no vuelve a salir al recargar", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<InstalarApp />);
    chromeOfreceInstalar();
    await user.click(screen.getByRole("button", { name: "Ahora no" }));
    expect(screen.queryByText("Lleva el torneo en tu celular")).not.toBeInTheDocument();

    unmount();
    render(<InstalarApp />);
    chromeOfreceInstalar();
    expect(screen.queryByText("Lleva el torneo en tu celular")).not.toBeInTheDocument();
  });

  it("en iPhone explica cómo agregarla a inicio", () => {
    ponerUA(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    );
    render(<InstalarApp />);
    expect(screen.getByText("Agregar a inicio")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Instalar app" })).not.toBeInTheDocument();
  });

  it("se va solo cuando la app termina de instalarse", () => {
    render(<InstalarApp />);
    chromeOfreceInstalar();
    expect(screen.getByText("Lleva el torneo en tu celular")).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(screen.queryByText("Lleva el torneo en tu celular")).not.toBeInTheDocument();
  });
});
