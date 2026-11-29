import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ datos: null as unknown, estado: {} as unknown }));
vi.mock("../api/sitioApi", () => ({ sitioApi: { get: vi.fn(async () => m.datos) } }));
vi.mock("../api/inscripcionesApi", () => ({ inscripcionesApi: { estado: vi.fn(async () => m.estado) } }));

import { SitioProvider, armarSitio } from "./SitioContext";
import { PrivacidadPage } from "../pages/public/PrivacidadPage";
import { reglasActuales } from "../lib/reglas";

const vacio = {
  whatsapp: null, email: null, ubicacion: null, youtube: null, instagram: null, facebook: null, tiktok: null,
  twitter: null, responsable_nombre: null, responsable_nit: null, responsable_domicilio: null, plazo_borrado: null,
};

describe("armarSitio", () => {
  it("lo guardado en el panel manda; lo vacío cae al valor de siempre", () => {
    const s = armarSitio({ ...vacio, whatsapp: "+573001112233", instagram: "https://instagram.com/mhc" }, null);
    expect(s.contacto.whatsapp).toBe("+573001112233");
    expect(s.contacto.ubicacion).toBe("Medellín, Colombia"); // el de siempre
    expect(s.redes.find((r) => r.key === "instagram")?.handle).toBe("@mhc");
  });

  it("las reglas del panel se aplican también a las funciones de la inscripción", () => {
    armarSitio(null, { min_jugadores: 9, max_jugadores: 14 });
    expect(reglasActuales().min_jugadores).toBe(9);
    armarSitio(null, { min_jugadores: 7, max_jugadores: 16 });
  });
});

describe("Política de privacidad con los datos del panel", () => {
  it("muestra el nombre legal, el NIT y el plazo que escribió el admin", async () => {
    m.datos = { ...vacio, responsable_nombre: "Corporación Deportiva X", responsable_nit: "900.123.456-7",
      responsable_domicilio: "Calle 10 # 20-30, Medellín", plazo_borrado: "Las fotos se borran 3 meses después del torneo." };
    render(<MemoryRouter><SitioProvider><PrivacidadPage /></SitioProvider></MemoryRouter>);
    expect(await screen.findByText(/Corporación Deportiva X, identificada con NIT 900\.123\.456-7/)).toBeInTheDocument();
    expect(screen.getByText(/Calle 10 # 20-30/)).toBeInTheDocument();
    expect(screen.getByText(/se borran 3 meses después del torneo/)).toBeInTheDocument();
  });

  it("sin datos en el panel usa el texto de siempre", async () => {
    m.datos = vacio;
    render(<MemoryRouter><SitioProvider><PrivacidadPage /></SitioProvider></MemoryRouter>);
    expect(await screen.findByText(/la organización del Medellín Handball Cup/)).toBeInTheDocument();
  });
});
