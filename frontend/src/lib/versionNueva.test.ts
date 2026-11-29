import { beforeEach, describe, expect, it, vi } from "vitest";
import { recargarSiHayVersionNueva } from "./versionNueva";

describe("recargarSiHayVersionNueva", () => {
  const recargar = vi.fn();
  beforeEach(() => {
    sessionStorage.clear();
    recargar.mockReset();
    Object.defineProperty(window, "location", { value: { ...window.location, reload: recargar }, writable: true });
  });

  it("recarga una vez cuando falta un archivo de la versión vieja, y no en bucle", () => {
    recargarSiHayVersionNueva();
    window.dispatchEvent(new Event("vite:preloadError"));
    expect(recargar).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("vite:preloadError"));
    expect(recargar).toHaveBeenCalledTimes(1);
  });
});
