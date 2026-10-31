/// <reference types="vitest" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

/**
 * En Vercel, las variables que el sitio necesita para funcionar tienen que
 * estar definidas en el panel: el .env local no se sube (está en .gitignore).
 *
 * Sin esto el build pasaba igual y el sitio publicado le pegaba a
 * http://localhost:5000 desde el celular de cada visitante (el default de
 * api/client.ts): todo fallaba y el deploy figuraba como exitoso. Solo corre
 * en Vercel (VERCEL=1) para no exigir nada en los builds locales.
 */
function exigirVariablesDeVercel(mode: string) {
  // Prefijo vacío: loadEnv devuelve también las variables del sistema, entre
  // ellas VERCEL. (Sin `process` a propósito: este archivo compila sin los
  // tipos de Node.)
  const env = loadEnv(mode, ".", "");
  if (!env.VERCEL) return;
  const problemas: string[] = [];

  const api = env.VITE_API_URL?.trim();
  if (!api) problemas.push("VITE_API_URL no está definida");
  else if (!/^https:\/\/.+\/api\/v1$/.test(api))
    problemas.push(
      `VITE_API_URL='${api}' debe ser https://<backend>/api/v1 (con https y sin barra final)`,
    );

  const sitio = env.VITE_SITE_URL?.trim();
  if (!sitio)
    problemas.push(
      "VITE_SITE_URL no está definida (vista previa al compartir en redes)",
    );
  else if (!/^https:\/\/.*[^/]$/.test(sitio))
    problemas.push(
      `VITE_SITE_URL='${sitio}' debe empezar con https:// y no terminar en /`,
    );

  if (problemas.length) {
    throw new Error(
      "Variables de entorno de Vercel mal configuradas:\n  · " +
        problemas.join("\n  · ") +
        "\nDefinilas en Vercel → Project → Settings → Environment Variables.",
    );
  }
}

// OJO: este es el ÚNICO archivo de configuración de Vite. Antes convivía con un
// vite.config.js y un vite.config.d.ts compilados de este mismo archivo y
// versionados por error. Vite resuelve `.js` ANTES que `.ts`, así que mandaba
// el compilado viejo y todo cambio hecho acá se ignoraba en silencio.
// tsconfig.node.json ahora lleva "noEmit": true para que no vuelvan a aparecer.
export default defineConfig(({ command, mode }) => {
  if (command === "build") exigirVariablesDeVercel(mode);
  return {
    plugins: [react()],
    server: {
      port: 5173,
    },
    test: {
      // jsdom y no el entorno node por defecto: la mitad de lo que vale la pena
      // probar acá toca el DOM o localStorage (la cola de envíos de la planilla).
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      // Los .test viven junto al código que prueban, no en un árbol paralelo:
      // así se actualizan en el mismo commit que el cambio.
      include: ["src/**/*.test.{ts,tsx}"],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            // React, el router y axios cambian una vez cada varios meses; el
            // código del torneo cambia durante la jornada. Separándolos, publicar
            // un arreglo invalida solo el chunk de la app: el hincha que ya
            // abrió el sitio ayer no vuelve a bajarse el framework entero.
            vendor: ["react", "react-dom", "react-router-dom", "axios"],
          },
        },
      },
    },
  };
});
