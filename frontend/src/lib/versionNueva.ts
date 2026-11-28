/**
 * Si subimos una versión nueva mientras alguien tiene la página abierta, sus
 * pantallas «perezosas» piden archivos que ya no existen y quedaba «Algo se
 * rompió» (y «Reintentar» no lo arreglaba). Vite avisa con `vite:preloadError`:
 * se recarga UNA vez para traer la versión nueva. La marca en sessionStorage
 * evita un bucle de recargas si el problema fuera otro.
 */
const CLAVE = "mhc_recarga_por_version";
const VENTANA_MS = 30_000;

export function recargarSiHayVersionNueva(): void {
  window.addEventListener("vite:preloadError", (evento) => {
    let ultima = 0;
    try {
      ultima = Number(sessionStorage.getItem(CLAVE) ?? 0);
    } catch {
      /* sin almacenamiento */
    }
    if (Date.now() - ultima < VENTANA_MS) return; // ya recargó hace poco: no insistir
    evento.preventDefault();
    try {
      sessionStorage.setItem(CLAVE, String(Date.now()));
    } catch {
      /* sin almacenamiento: igual recarga una vez */
    }
    window.location.reload();
  });
}
