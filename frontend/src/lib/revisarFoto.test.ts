import { describe, expect, it, vi } from "vitest";

vi.mock("./detectorCaras", () => ({ detectarCaras: vi.fn(async () => null) }));

import { avisosFoto, medirPixeles, revisarFoto, type Medidas } from "./revisarFoto";

/** Imagen RGBA de prueba a partir de una función de gris por píxel. */
function imagen(ancho: number, alto: number, gris: (x: number, y: number) => number) {
  const rgba = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      const v = gris(x, y);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
  return rgba;
}

const BUENA: Medidas = { ancho: 1200, alto: 1600, brillo: 120, nitidez: 170 };
const CARA_BIEN = [{ centroX: 0.5, ancho: 0.4 }];

describe("medirPixeles", () => {
  it("un tablero de ajedrez es nítido y uno liso no", () => {
    const tablero = medirPixeles(imagen(40, 40, (x, y) => ((x + y) % 2 ? 255 : 0)), 40, 40);
    const liso = medirPixeles(imagen(40, 40, () => 128), 40, 40);
    expect(tablero.nitidez).toBeGreaterThan(1000);
    expect(liso.nitidez).toBe(0);
    expect(liso.brillo).toBeCloseTo(128);
  });
});

describe("avisosFoto", () => {
  it("una foto buena no tiene avisos", () => {
    expect(avisosFoto("cara", BUENA, CARA_BIEN)).toEqual([]);
    expect(avisosFoto("documento", { ...BUENA, nitidez: 900 }, null)).toEqual([]);
  });

  it("avisa oscura, clara, borrosa y pequeña", () => {
    expect(avisosFoto("cara", { ...BUENA, brillo: 20 }, CARA_BIEN)[0]).toMatch(/muy oscura/);
    // Oscura y con poco contraste: solo el aviso de luz, no también «borrosa».
    expect(avisosFoto("cara", { ...BUENA, brillo: 20, nitidez: 3 }, CARA_BIEN)).toHaveLength(1);
    expect(avisosFoto("cara", { ...BUENA, brillo: 250 }, CARA_BIEN)[0]).toMatch(/muy clara/);
    expect(avisosFoto("cara", { ...BUENA, nitidez: 5 }, CARA_BIEN)[0]).toMatch(/borrosa/);
    expect(avisosFoto("documento", { ...BUENA, nitidez: 30 }, null)[0]).toMatch(/no se lean los datos/);
    expect(avisosFoto("documento", { ...BUENA, ancho: 500, alto: 400, nitidez: 900 }, null)[0]).toMatch(/muy pequeña/);
  });

  it("una foto apenas suave pasa (no molesta con fotos aceptables)", () => {
    expect(avisosFoto("cara", { ...BUENA, nitidez: 36 }, CARA_BIEN)).toEqual([]);
  });

  it("en la de la cara: ninguna, varias, lejos o a un lado", () => {
    expect(avisosFoto("cara", BUENA, [])[0]).toMatch(/No se ve una cara/);
    expect(avisosFoto("cara", BUENA, [CARA_BIEN[0], CARA_BIEN[0]])[0]).toMatch(/más de una persona/);
    expect(avisosFoto("cara", BUENA, [{ centroX: 0.5, ancho: 0.08 }])[0]).toMatch(/muy lejos/);
    expect(avisosFoto("cara", BUENA, [{ centroX: 0.9, ancho: 0.3 }])[0]).toMatch(/a un lado/);
  });

  it("sin detector (null) no inventa avisos de cara, y el documento no busca caras", () => {
    expect(avisosFoto("cara", BUENA, null)).toEqual([]);
    expect(avisosFoto("documento", { ...BUENA, nitidez: 900 }, [])).toEqual([]);
  });
});

describe("revisarFoto", () => {
  it("si el navegador no puede leer la foto, no hay avisos (nunca bloquea)", async () => {
    expect(await revisarFoto(new Blob(["no es imagen"]), "cara")).toEqual([]);
  });
});
