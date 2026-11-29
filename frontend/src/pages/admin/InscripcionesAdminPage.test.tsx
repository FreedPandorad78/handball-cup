import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ConfigInscripcion, CuentaEntrenador, InscripcionResumen } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({
  config: null as unknown as ConfigInscripcion,
  lista: [] as InscripcionResumen[],
  crearEntrenador: vi.fn(),
  entrenadores: [] as CuentaEntrenador[],
  guardarConfig: vi.fn(),
  create: vi.fn(),
}));

vi.mock("../../context/SitioContext", () => ({
  useSitio: () => ({ recargar: vi.fn(async () => {}), reglas: { min_jugadores: 7, max_jugadores: 16, max_asistentes: 2, max_inscripciones: 8 } }),
}));
vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    config: vi.fn(async () => api.config),
    list: vi.fn(async () => api.lista),
    entrenadores: vi.fn(async () => api.entrenadores),
    crearEntrenador: api.crearEntrenador,
    guardarConfig: api.guardarConfig,
    create: api.create,
  },
}));

import { InscripcionesAdminPage, mensajeInvitacion } from "./InscripcionesAdminPage";

function Donde() {
  const l = useLocation();
  return <p>EN {l.pathname + l.search}</p>;
}

function app() {
  return render(
    <MemoryRouter initialEntries={["/admin/inscripciones"]}>
      <Routes>
        <Route path="/admin/inscripciones" element={<InscripcionesAdminPage />} />
        <Route path="/admin/inscripciones/*" element={<Donde />} />
      </Routes>
    </MemoryRouter>,
  );
}

const fila = (over: Partial<InscripcionResumen>): InscripcionResumen => ({
  id: 1,
  delegado_id: 1,
  delegado_nombre: "Luis Gómez",
  delegado_correo: "luis@gmail.com",
  delegado_telefono: null,
  nombre_equipo: "Halcones",
  categoria: "CADETE_MASCULINO",
  estado: "ENVIADA",
  editable: false,
  observacion: null,
  equipo_id: null,
  total_jugadores: 9,
  total_asistentes: 0,
  fotos_pendientes: 0,
  faltantes: [],
  politica_version: null,
  politica_aceptada_at: null,
  enviada_at: null,
  revisada_at: null,
  created_at: null,
  updated_at: null,
  alertas: 0,
  ...over,
});

beforeEach(() => {
  api.config = { abiertas: false, codigo: null, anio_edicion: null, updated_at: null };
  api.lista = [];
  api.entrenadores = [];
  api.guardarConfig.mockReset();
  api.create.mockReset();
});

describe("InscripcionesAdminPage", () => {
  it("abre las inscripciones guardando también el código escrito", async () => {
    api.guardarConfig.mockResolvedValue({ ...api.config, abiertas: true, codigo: "MHC2026" });
    const user = userEvent.setup();
    app();
    await user.type(await screen.findByLabelText("Código del torneo"), "MHC2026");
    await user.click(screen.getByRole("button", { name: "Abrir inscripciones" }));

    await waitFor(() => expect(api.guardarConfig).toHaveBeenCalledWith({ abiertas: true, codigo: "MHC2026" }));
    expect(await screen.findByText("Inscripciones abiertas")).toBeInTheDocument();
    // Ya abiertas, ofrece el mensaje listo para los entrenadores.
    expect(screen.getByText(/Crea tu cuenta con el código del torneo: MHC2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compartir por WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/?text="),
    );
  });

  it("sin código muestra el error del backend junto al campo", async () => {
    api.guardarConfig.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: { error: { message: "x", details: { codigo: "Define el código del torneo antes de abrir las inscripciones." } } },
      },
    });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Abrir inscripciones" }));
    expect(api.guardarConfig).toHaveBeenCalledWith({ abiertas: true, codigo: null });
    await waitFor(() => expect(screen.getByLabelText("Código del torneo")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Inscripciones cerradas")).toBeInTheDocument();
  });

  it("el mensaje de invitación lleva el enlace y el código", () => {
    const m = mensajeInvitacion("https://x.co/inscripcion", "ABC1");
    expect(m).toContain("https://x.co/inscripcion");
    expect(m).toContain("ABC1");
    expect(m).not.toContain("Guía");
    expect(mensajeInvitacion("https://x.co/inscripcion", "ABC1", "https://x.co/guia-entrenador")).toContain(
      "Guía paso a paso: https://x.co/guia-entrenador",
    );
  });

  it("lista las inscripciones con su alerta, filtra por estado y abre la revisión", async () => {
    api.lista = [
      fila({ id: 1, nombre_equipo: "Halcones", alertas: 2 }),
      fila({ id: 2, nombre_equipo: "Águilas", estado: "BORRADOR" }),
    ];
    const user = userEvent.setup();
    app();
    expect(await screen.findByText("Tienes 1 inscripción esperando revisión.")).toBeInTheDocument();
    expect(screen.getByText("⚠ 2 documentos repetidos")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sin enviar (1)" }));
    expect(screen.queryByText("Halcones")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    await user.click(screen.getByRole("link", { name: /Halcones/ }));
    expect(await screen.findByText("EN /admin/inscripciones/1")).toBeInTheDocument();
  });

  it("inscribe a nombre de un entrenador y pasa a llenarla", async () => {
    api.entrenadores = [
      { id: 4, nombre: "Luis Gómez", correo: "luis@gmail.com", telefono: null, activo: true, total_inscripciones: 0 },
      { id: 5, nombre: "Inactivo Uno", correo: "x@gmail.com", telefono: null, activo: false, total_inscripciones: 0 },
    ];
    api.create.mockResolvedValue({ id: 12 });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Inscribir a nombre de un entrenador" }));
    const dialogo = screen.getByRole("dialog", { name: "Inscribir a nombre de un entrenador" });
    const select = await within(dialogo).findByLabelText("Entrenador");
    // Las cuentas desactivadas no se ofrecen.
    expect(within(select).queryByText(/Inactivo/)).not.toBeInTheDocument();
    await user.selectOptions(select, "4");
    await user.type(within(dialogo).getByLabelText("Nombre del equipo"), "Leones");
    await user.selectOptions(within(dialogo).getByLabelText("Categoría"), "CADETE_FEMENINO");
    await user.click(within(dialogo).getByRole("button", { name: "Crear y llenar" }));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({ nombre_equipo: "Leones", categoria: "CADETE_FEMENINO", delegado_id: 4 }),
    );
    expect(await screen.findByText("EN /admin/inscripciones/12/llenar?paso=jugadores")).toBeInTheDocument();
  });

  it("si el entrenador no tiene cuenta, el organizador se la crea ahí mismo", async () => {
    api.entrenadores = [];
    api.crearEntrenador.mockResolvedValue({ id: 9, nombre: "Marta Ríos", correo: "marta@gmail.com", telefono: "+573112223344", activo: true, total_inscripciones: 0 });
    api.create.mockResolvedValue({ id: 13 });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Inscribir a nombre de un entrenador" }));
    const dialogo = screen.getByRole("dialog", { name: "Inscribir a nombre de un entrenador" });
    await user.click(await within(dialogo).findByRole("button", { name: "¿No aparece? Créale la cuenta aquí" }));
    await user.type(within(dialogo).getByLabelText("Nombre completo"), "Marta Ríos");
    await user.type(within(dialogo).getByLabelText(/Correo/), "marta@gmail.com");
    await user.type(within(dialogo).getByLabelText("WhatsApp"), "3112223344");
    await user.type(within(dialogo).getByLabelText("Contraseña temporal"), "clave-temporal-1");
    await user.click(within(dialogo).getByRole("button", { name: "Crear cuenta" }));
    // Sin + pide el indicativo y no la crea.
    expect(await within(dialogo).findByText(/con \+ y el indicativo/)).toBeInTheDocument();
    expect(api.crearEntrenador).not.toHaveBeenCalled();
    await user.clear(within(dialogo).getByLabelText("WhatsApp"));
    await user.type(within(dialogo).getByLabelText("WhatsApp"), "+57 311 222 3344");
    await user.click(within(dialogo).getByRole("button", { name: "Crear cuenta" }));
    expect(api.crearEntrenador).toHaveBeenCalledWith({
      nombre: "Marta Ríos", correo: "marta@gmail.com", telefono: "+57 311 222 3344", password: "clave-temporal-1",
    });
    expect(await within(dialogo).findByText(/Cuenta creada/)).toBeInTheDocument();
    // Queda elegida: se sigue con el equipo.
    expect(within(dialogo).getByLabelText("Entrenador")).toHaveValue("9");
    await user.type(within(dialogo).getByLabelText("Nombre del equipo"), "Leones");
    await user.selectOptions(within(dialogo).getByLabelText("Categoría"), "CADETE_FEMENINO");
    await user.click(within(dialogo).getByRole("button", { name: "Crear y llenar" }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({ nombre_equipo: "Leones", categoria: "CADETE_FEMENINO", delegado_id: 9 }),
    );
  });

  it("las reglas de la inscripción se cambian desde aquí", async () => {
    const user = userEvent.setup();
    app();
    const minimo = await screen.findByLabelText("Mínimo de jugadores");
    expect(minimo).toHaveValue(7);
    await user.clear(minimo);
    await user.type(minimo, "8");
    await user.click(screen.getByRole("button", { name: "Guardar reglas" }));
    await waitFor(() =>
      expect(api.guardarConfig).toHaveBeenCalledWith({ min_jugadores: 8, max_jugadores: 16, max_asistentes: 2, max_inscripciones: 8 }),
    );
  });
});

