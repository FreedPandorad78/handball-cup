import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// OJO: este es el ÚNICO archivo de configuración de Vite. Antes convivía con un
// vite.config.js y un vite.config.d.ts compilados de este mismo archivo y
// versionados por error. Vite resuelve `.js` ANTES que `.ts`, así que mandaba
// el compilado viejo y todo cambio hecho acá se ignoraba en silencio.
// tsconfig.node.json ahora lleva "noEmit": true para que no vuelvan a aparecer.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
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
});
