/**
 * Registra el service worker (public/sw.js) solo en el build de producción.
 * En desarrollo no: Vite recarga los módulos solo y un service worker en medio
 * confunde más de lo que ayuda.
 */
export function registrarServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* sin service worker la app funciona igual; solo no se ofrece instalar */
    });
  });
}
