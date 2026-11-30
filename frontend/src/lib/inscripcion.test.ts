import { describe, expect, it } from "vitest";
import type { InscripcionResumen, Persona } from "../api/inscripcionesApi";
import { errorDocumento, errorNombre, limpiarDocumento, limpiarNombre, numeroWhatsApp, errorTelefono, aniosDeNacimiento, camisetasOcupadas, enlaceWhatsApp, fechaDePartes, formatoFecha, partesDeFecha, resumenProgreso, fotosDe, fotosFaltantes } from "./inscripcion";

const resumen = (over: Partial<InscripcionResumen>): InscripcionResumen => ({
  id: 1,
  delegado_id: 1,
  delegado_nombre: "Profe",
  delegado_correo: "luis@gmail.com",
  delegado_telefono: "3001234567",
  nombre_equipo: "Halcones",
  categoria: "CADETE_MASCULINO",
  estado: "BORRADOR",
  editable: true,
  observacion: null,
  equipo_id: null,
  total_jugadores: 0,
  total_asistentes: 0,
  fotos_pendientes: 0,
  faltantes: ["Inscribe al menos 7 jugadores (llevas 0)."],
  politica_version: null,
  politica_aceptada_at: null,
  enviada_at: null,
  revisada_at: null,
  created_at: null,
  updated_at: null,
  ...over,
});

describe("fecha de nacimiento en tres listas", () => {
  it("arma la fecha ISO con ceros a la izquierda", () => {
    expect(fechaDePartes({ dia: "5", mes: "3", anio: "2011" })).toBe("2011-03-05");
  });

  it("rechaza fechas incompletas o que no existen", () => {
    expect(fechaDePartes({ dia: "", mes: "3", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "31", mes: "2", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "29", mes: "2", anio: "2011" })).toBeNull();
    expect(fechaDePartes({ dia: "29", mes: "2", anio: "2012" })).toBe("2012-02-29");
  });

  it("separa una fecha guardada para editarla", () => {
    expect(partesDeFecha("2011-03-05")).toEqual({ dia: "5", mes: "3", anio: "2011" });
    expect(partesDeFecha(null)).toEqual({ dia: "", mes: "", anio: "" });
    expect(fechaDePartes(partesDeFecha("2010-12-31"))).toBe("2010-12-31");
  });

  it("ofrece años desde hace 3 hasta hace 90, del más reciente al más viejo", () => {
    const anios = aniosDeNacimiento(new Date(2026, 10, 20));
    expect(anios[0]).toBe(2023);
    expect(anios[anios.length - 1]).toBe(1936);
  });

  it("muestra la fecha en palabras", () => {
    expect(formatoFecha("2011-03-05")).toBe("5 de marzo de 2011");
  });
});

describe("progreso de una inscripción", () => {
  it("una vacía arranca en cero", () => {
    expect(resumenProgreso(resumen({})).porcentaje).toBe(0);
  });

  it("sin faltantes está completa", () => {
    const r = resumenProgreso(resumen({ total_jugadores: 10, faltantes: [] }));
    expect(r.porcentaje).toBe(100);
    expect(r.texto).toMatch(/ya la puedes enviar/);
  });

  it("con faltantes nunca llega al 100 y dice qué falta", () => {
    const r = resumenProgreso(resumen({ total_jugadores: 7, fotos_pendientes: 1, faltantes: ["x"] }));
    expect(r.porcentaje).toBeLessThan(100);
    expect(r.texto).toBe("7 de 16 jugadores · 1 foto pendiente");
  });

  it("una enviada no muestra avance pendiente", () => {
    expect(resumenProgreso(resumen({ estado: "ENVIADA", editable: false, total_jugadores: 12 })).texto).toBe(
      "12 jugadores",
    );
  });
});

describe("ayudas", () => {
  it("las camisetas ocupadas excluyen a la persona que se edita", () => {
    const p = (id: number, n: number | null) => ({ id, numero_camiseta: n }) as Persona;
    const ocupadas = camisetasOcupadas([p(1, 7), p(2, 10), p(3, null)], 1);
    expect([...ocupadas]).toEqual([10]);
  });

  it("arma el enlace de WhatsApp solo con un número real", () => {
    expect(enlaceWhatsApp("Hola, ayuda", "+57 300 123 4567")).toBe(
      "https://wa.me/573001234567?text=Hola%2C%20ayuda",
    );
    expect(enlaceWhatsApp("Hola", "")).toBeNull();
  });
});

describe("nombres de personas", () => {
  it("acepta nombres reales con tildes, ñ, guion y apóstrofo", () => {
    expect(errorNombre("María José Ñáñez")).toBeNull();
    expect(errorNombre("  Ana   Pérez-Gómez ")).toBeNull();
    expect(errorNombre("Liam O'Neill")).toBeNull();
    expect(errorNombre("Jose\u0301 Pe\u0301rez".normalize("NFC"))).toBeNull();
  });

  it("rechaza números, símbolos y nombres sin apellido", () => {
    expect(errorNombre("12345678")).toMatch(/no lleva números/);
    expect(errorNombre("Juan 2")).toMatch(/no lleva números/);
    expect(errorNombre("Juan Pérez!")).toMatch(/solo letras/);
    expect(errorNombre("Juan")).toMatch(/nombre y el apellido/);
    expect(errorNombre("")).toMatch(/nombre completo/);
  });

  it("no deja escribir números ni símbolos en el nombre", () => {
    expect(limpiarNombre("Juan3 Pérez#")).toBe("Juan Pérez");
    expect(limpiarNombre("Ana-María O'Neill")).toBe("Ana-María O'Neill");
  });
});

describe("números de documento", () => {
  it("los documentos colombianos llevan solo números", () => {
    expect(errorDocumento("TI", "1.020.345")).toBeNull();
    expect(errorDocumento("CC", "71 234 567")).toBeNull();
    expect(errorDocumento("TI", "abcdefg")).toMatch(/solo números/);
    expect(errorDocumento("RC", "1020A345")).toMatch(/solo números/);
    expect(errorDocumento("CC", "123")).toMatch(/de 5 a 11/);
    expect(errorDocumento("CC", "123456789012")).toMatch(/de 5 a 11/);
  });

  it("pasaporte y otro admiten letras pero llevan algún número", () => {
    expect(errorDocumento("PASAPORTE", "ab123456")).toBeNull();
    expect(errorDocumento("OTRO", "V-12.345.678")).toBeNull();
    expect(errorDocumento("PASAPORTE", "ABCDEF")).toMatch(/al menos un número/);
    expect(errorDocumento("TI", "")).toMatch(/Escribe el número/);
  });

  it("a un documento de solo números no le entran letras al escribir", () => {
    expect(limpiarDocumento("TI", "10a20.3b45")).toBe("1020.345");
    expect(limpiarDocumento("PASAPORTE", "AB12#34")).toBe("AB1234");
  });
});

describe("errorTelefono", () => {
  it("acepta cualquier número con + y el indicativo", () => {
    for (const ok of ["+57 300 123 4567", "0057 300 123 4567", "+58 412 123 4567", "0058 412 1234567", "+1 (305) 555-0123"]) {
      expect(errorTelefono(ok)).toBeNull();
    }
  });
  it("pide el + a todos, también a los colombianos", () => {
    expect(errorTelefono("300 123 4567")).toMatch(/con \+ y el indicativo/);
    expect(errorTelefono("57 300 123 4567")).toMatch(/con \+ y el indicativo/);
    expect(errorTelefono("412 123 4567")).toMatch(/con \+ y el indicativo/);
  });
  it("rechaza lo que no es un número", () => {
    expect(errorTelefono("")).toBe("Escribe tu número de WhatsApp.");
    expect(errorTelefono("123")).toBe("Escribe tu número de WhatsApp.");
    expect(errorTelefono("+57 300 123 456")).toMatch(/después del \+57 van 10 cifras/);
  });
});

describe("numeroWhatsApp", () => {
  it("agrega el 57 a los celulares colombianos y respeta el indicativo escrito", () => {
    expect(numeroWhatsApp("300 123 4567")).toBe("573001234567");
    expect(numeroWhatsApp("+58 412 1234567")).toBe("584121234567");
    expect(numeroWhatsApp("+573001234567")).toBe("573001234567");
    expect(numeroWhatsApp(null)).toBe("");
  });
});

describe("camiseta (s/n)", () => {
  it("muestra el número o «s/n» y ordena los sin número al final", async () => {
    const { camiseta, compararCamiseta } = await import("./format");
    expect(camiseta(7)).toBe("7");
    expect(camiseta(null)).toBe("s/n");
    expect([null, 9, 3, null].sort(compararCamiseta)).toEqual([3, 9, null, null]);
  });
});

describe("foto de atrás del documento (2026-11-30)", () => {
  const base = {
    id: 1, inscripcion_id: 1, tipo: "JUGADOR", nombre: "Ana", numero_camiseta: null, tipo_documento: "TI",
    numero_documento: "1020304", fecha_nacimiento: "2011-05-20", edad: 15, tiene_foto_cara: true,
    tiene_foto_documento: true, observacion: null, created_at: null, updated_at: null,
  } as Persona;

  it("la TI pide tres fotos y cuenta el reverso que falta", () => {
    const ti = { ...base, pide_reverso: true, tiene_foto_reverso: false };
    expect(fotosDe(ti)).toEqual(["cara", "documento", "reverso"]);
    expect(fotosFaltantes(ti)).toBe(1);
    expect(fotosFaltantes({ ...ti, tiene_foto_reverso: true })).toBe(0);
  });

  it("el pasaporte sigue con dos", () => {
    const pas = { ...base, tipo_documento: "PASAPORTE", pide_reverso: false } as Persona;
    expect(fotosDe(pas)).toEqual(["cara", "documento"]);
    expect(fotosFaltantes(pas)).toBe(0);
  });
});
