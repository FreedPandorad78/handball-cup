import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/globals.css";
import { registrarServiceWorker } from "./lib/registrarSW";
import { aguantarTraductor } from "./lib/traductor";

// Antes de pintar nada: con el traductor del navegador activo, React tumbaba la página.
aguantarTraductor();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registrarServiceWorker();
