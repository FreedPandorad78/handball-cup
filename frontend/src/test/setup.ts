import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * localStorage para el entorno de pruebas.
 *
 * Node 26 expone un `localStorage` global experimental que queda `undefined`
 * si no se arranca con --localstorage-file, y tapa al que aporta jsdom. El
 * resultado es que `typeof localStorage === "undefined"` incluso dentro de
 * jsdom, y la cola de envíos de la planilla —que vive ahí— no se puede probar.
 *
 * Se instala una implementación mínima en memoria solo cuando falta, así la
 * suite no depende de la versión de Node ni de banderas al arrancarlo.
 */
function instalarLocalStorage() {
  if (typeof globalThis.localStorage !== "undefined") return;

  let datos = new Map<string, string>();
  const almacen: Storage = {
    get length() {
      return datos.size;
    },
    clear: () => {
      datos = new Map();
    },
    getItem: (k) => datos.get(String(k)) ?? null,
    key: (i) => [...datos.keys()][i] ?? null,
    removeItem: (k) => {
      datos.delete(String(k));
    },
    setItem: (k, v) => {
      datos.set(String(k), String(v));
    },
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: almacen,
    configurable: true,
    writable: true,
  });
}

instalarLocalStorage();

// jsdom no trae scrollIntoView ni scrollTo (no dibuja la página). La planilla
// los usa para llevar la vista a una sección; sin esto la suite terminaba con
// «Unhandled error» aunque todas las pruebas pasaran. En el navegador existen.
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
if (typeof window !== "undefined") {
  window.scrollTo = () => {};
}

// Cada test arranca con el DOM limpio y sin restos del anterior: la cola de
// envíos persiste en localStorage y se filtraría entre pruebas.
afterEach(() => {
  cleanup();
  localStorage.clear();
});
