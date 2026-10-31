import { describe, expect, it } from "vitest";
import { formatFecha, formatFechaHora, iniciales, inicialesEquipo, textoSobre, palabraMasLarga, formatFechaSinAnio } from "./format";

describe("formatFecha", () => {
  it("formatea sin correr el día por zona horaria", () => {
    // El bug clásico: new Date("2026-08-10") se interpreta en UTC y en
    // Colombia (UTC-5) muestra el 9.
    expect(formatFecha("2026-08-10")).toBe("10 ago 2026");
  });

  it("devuelve la entrada tal cual si no es una fecha", () => {
    expect(formatFecha("no-es-fecha")).toBe("no-es-fecha");
  });
});

describe("formatFechaHora", () => {
  it("convierte a la hora local de quien mira", () => {
    // El backend guarda en UTC; el organizador necesita hora de cancha.
    const d = new Date("2026-09-22T22:22:26+00:00");
    const esperado = `${d.getDate()} sep 2026, ${String(d.getHours()).padStart(2, "0")}:22`;
    expect(formatFechaHora("2026-09-22T22:22:26+00:00")).toBe(esperado);
  });

  it("no revienta con una fecha inválida", () => {
    expect(formatFechaHora("cualquier cosa")).toBe("cualquier cosa");
  });
});

describe("inicialesEquipo", () => {
  it.each([
    ["CORAZONISTA MED_A", "CMA"],
    ["CORAZONISTA MED_B", "CMB"],
    ["CORAZONISTA MED_C", "CMC"],
  ])("distingue %s como %s", (nombre, esperado) => {
    // Con dos letras los tres eran «CM» y el escudo confundía en vez de orientar.
    expect(inicialesEquipo(nombre)).toBe(esperado);
  });

  it("separa equipos que chocaban con dos letras", () => {
    expect(inicialesEquipo("CLUB SABANETA")).not.toBe(
      inicialesEquipo("COLEGIO SAN IGNACIO"),
    );
    expect(inicialesEquipo("PUNTA ARENAS CHILE A")).not.toBe(
      inicialesEquipo("PUNTA ARENAS CHILE B"),
    );
  });

  it("aguanta un nombre de una sola palabra", () => {
    expect(inicialesEquipo("COLBOY")).toBe("COL");
  });

  it("no revienta con un nombre vacío", () => {
    expect(inicialesEquipo("   ")).toBe("?");
  });
});

describe("iniciales", () => {
  it("toma las dos primeras palabras", () => {
    expect(iniciales("Simón Quintero Ríos")).toBe("SQ");
  });
});

describe("textoSobre", () => {
  /** Paleta que el backend asigna a los equipos (equipo.color). */
  const PALETA = [
    "#2a6f97",
    "#c8a84b",
    "#b5651d",
    "#5c8001",
    "#7b2cbf",
    "#c9184a",
    "#118ab2",
    "#e07a5f",
  ];

  function contraste(fondo: string, texto: string) {
    const lum = (hex: string) => {
      const h = hex.replace("#", "");
      const [r, g, b] = [0, 2, 4].map(
        (i) => parseInt(h.slice(i, i + 2), 16) / 255,
      );
      const canal = (c: number) =>
        c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
    };
    const [a, b] = [lum(fondo), lum(texto)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }

  it("usa texto claro sobre un fondo oscuro", () => {
    expect(textoSobre("#0f1923")).toBe("#f5f4f0");
  });

  it("usa texto oscuro sobre el dorado de la marca", () => {
    // Con el umbral viejo salía crema, a 2.08:1.
    expect(textoSobre("#c8a84b")).toBe("#0f1923");
  });

  it.each(PALETA)(
    "elige el texto de mayor contraste sobre %s",
    (color) => {
      const elegido = textoSobre(color);
      const otro = elegido === "#0f1923" ? "#f5f4f0" : "#0f1923";
      expect(contraste(color, elegido)).toBeGreaterThan(
        contraste(color, otro),
      );
    },
  );

  it("ningún color de la paleta baja de 3:1", () => {
    // 3:1 es el piso de AA para texto grande, que es lo que hay en el escudo.
    //
    // Tres colores (#b5651d, #5c8001, #118ab2) se quedan entre 4.0 y 4.5:1 y
    // NO alcanzan el 4.5:1 de AA para texto normal, con ninguno de los dos
    // colores de texto. Eso ya no lo puede arreglar textoSobre: hay que
    // oscurecer esos tres en COLOR_PALETTE (backend, app/models/equipo.py).
    // El test fija el piso actual para que nadie lo empeore sin enterarse.
    const flojos = PALETA.map((c) => [c, contraste(c, textoSobre(c))] as const)
      .filter(([, ratio]) => ratio < 3)
      .map(([c]) => c);
    expect(flojos).toEqual([]);
  });

  it("deja registrados los colores que no llegan a AA para texto normal", () => {
    // Si alguien arregla la paleta, este test falla y hay que actualizarlo:
    // es la señal de que el pendiente se resolvió.
    const bajoAA = PALETA.filter((c) => contraste(c, textoSobre(c)) < 4.5);
    expect(bajoAA).toEqual(["#b5651d", "#5c8001", "#118ab2"]);
  });

  it("cae a texto claro si el color no es hex de 6 dígitos", () => {
    expect(textoSobre("rojo")).toBe("#f5f4f0");
  });
});

describe("palabraMasLarga", () => {
  it("mide la palabra más larga del nombre", () => {
    expect(palabraMasLarga("GIMNASIO INTERNACIONAL")).toBe(13);
    expect(palabraMasLarga("  CLUB  ITAGUI ")).toBe(6);
    expect(palabraMasLarga("")).toBe(0);
  });
});

describe("formatFechaSinAnio", () => {
  it("deja día y mes", () => {
    expect(formatFechaSinAnio("2026-08-09")).toBe("9 ago");
    expect(formatFechaSinAnio("mal")).toBe("mal");
  });
});
