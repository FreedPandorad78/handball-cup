import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/globals.css";
import { registrarServiceWorker } from "./lib/registrarSW";
import { aguantarTraductor } from "./lib/traductor";
import { recargarSiHayVersionNueva } from "./lib/versionNueva";

// Antes de pintar nada: con el traductor del navegador activo, React tumbaba la página.
aguantarTraductor();
// Una versión nueva subida durante el torneo no deja pestañas rotas.
recargarSiHayVersionNueva();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registrarServiceWorker();
