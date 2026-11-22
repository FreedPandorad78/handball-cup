import { describe, expect, it } from "vitest";
import { FotoInvalida, MAX_BYTES_FOTO, medidasObjetivo, prepararFoto } from "./comprimirFoto";

describe("medidasObjetivo", () => {
  it("achica conservando la proporción", () => {
    expect(medidasObjetivo(4000, 3000, 2000)).toEqual({ ancho: 2000, alto: 1500 });
    expect(medidasObjetivo(3000, 4000, 1200)).toEqual({ ancho: 900, alto: 1200 });
  });

  it("nunca agranda una foto chica", () => {
    expect(medidasObjetivo(640, 480, 1200)).toEqual({ ancho: 640, alto: 480 });
  });
});

describe("prepararFoto", () => {
  // En jsdom no hay decodificador de imágenes: es el mismo caso que un
  // celular con un formato que el navegador no sabe abrir.
  it("si el navegador no puede leerla, sube la original", async () => {
    const original = new File([new Uint8Array(1000)], "foto.jpg", { type: "image/jpeg" });
    await expect(prepararFoto(original, "cara")).resolves.toBe(original);
  });

  it("rechaza lo que no es una imagen", async () => {
    const pdf = new File(["%PDF"], "doc.pdf", { type: "application/pdf" });
    await expect(prepararFoto(pdf, "documento")).rejects.toBeInstanceOf(FotoInvalida);
  });

  it("rechaza una original de más de 10 MB que no se pudo achicar", async () => {
    const pesada = new File([new Uint8Array(MAX_BYTES_FOTO + 1)], "x.jpg", { type: "image/jpeg" });
    await expect(prepararFoto(pesada, "cara")).rejects.toThrow(/demasiado pesada/);
  });
});
