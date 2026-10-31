/*
 * Service worker mínimo de Medellín Handball Cup.
 *
 * Existe para dos cosas:
 *   1. Que Chrome ofrezca "Instalar app" (exige un service worker que
 *      responda a la navegación).
 *   2. Mostrar una página clara de "Sin conexión" en vez del dinosaurio.
 *
 * NO guarda en caché la app ni los datos, a propósito: el día del torneo nadie
 * debe ver una versión vieja de la página ni un marcador viejo. Las peticiones
 * a la API y los archivos de /assets pasan directo a la red, sin tocarlos (la
 * cola de envíos de la planilla vive en la app, no acá).
 */
const CACHE = "mhc-offline-v2";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icon-192.png"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) =>
        Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // El logo de la página sin conexión: red primero, y si no hay, el guardado.
  if (new URL(event.request.url).pathname === "/icon-192.png") {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match("/icon-192.png").then((r) => r || Response.error()),
      ),
    );
    return;
  }
  // Solo la navegación entre páginas; todo lo demás sigue su curso normal.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(OFFLINE).then((r) => r || Response.error()),
    ),
  );
});
