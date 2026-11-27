import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Inscripcion, Persona } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({
  inscripcion: null as unknown as Inscripcion,
  aprobar: vi.fn(),
  observar: vi.fn(),
  clave: vi.fn(),
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    get: vi.fn(async () => structuredClone(api.inscripcion)),
    aprobar: api.aprobar,
    observar: api.observar,
    claveEntrenador: api.clave,
    verFoto: vi.fn(async () => new Blob(["x"], { type: "image/jpeg" })),
  },
}));

import { InscripcionRevisionPage } from "./InscripcionRevisionPage";

const persona = (over: Partial<Persona>): Persona => ({
  id: 1,
  inscripcion_id: 5,
  tipo: "JUGADOR",
  nombre: "Juan Pérez",
  numero_camiseta: 9,
  tipo_documento: "TI",
  numero_documento: "1020345",
  fecha_nacimiento: "2011-05-20",
  edad: 15,
  tiene_foto_cara: true,
  tiene_foto_documento: true,
  observacion: null,
  created_at: null,
  updated_at: null,
  ...over,
});

function inscripcion(over: Partial<Inscripcion> = {}): Inscripcion {
  return {
    id: 5,
    delegado_id: 1,
    delegado_nombre: "Luis Gómez",
    delegado_correo: "luis@gmail.com",
    delegado_telefono: "3001234567",
    nombre_equipo: "Halcones",
    categoria: "CADETE_MASCULINO",
    estado: "ENVIADA",
    editable: false,
    observacion: null,
    equipo_id: null,
    total_jugadores: 2,
    total_asistentes: 0,
    fotos_pendientes: 0,
    faltantes: [],
    politica_version: "2026-11",
    politica_aceptada_at: "2026-11-21T15:00:00Z",
    enviada_at: "2026-11-21T15:00:00Z",
    revisada_at: null,
    created_at: null,
    updated_at: null,
    personas: [
      persona({ id: 1, nombre: "Juan Pérez" }),
      persona({ id: 2, nombre: "Ana Ruiz", numero_camiseta: 4, numero_documento: "1020999" }),
    ],
    alertas: [],
    ...over,
  };
}

function app() {
  return render(
    <MemoryRouter initialEntries={["/admin/inscripciones/5"]}>
      <Routes>
        <Route path="/admin/inscripciones/:id" element={<InscripcionRevisionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  // jsdom no implementa las URL de blob con que se muestran las fotos privadas.
  URL.createObjectURL = vi.fn(() => "blob:foto");
  URL.revokeObjectURL = vi.fn();
  api.inscripcion = inscripcion();
  api.aprobar.mockReset();
  api.observar.mockReset();
});

describe("InscripcionRevisionPage", () => {
  it("muestra los datos de cada persona con sus fotos y el contacto del entrenador", async () => {
    app();
    expect(await screen.findByRole("heading", { name: "Halcones" })).toBeInTheDocument();
    expect(screen.getByText("luis@gmail.com")).toBeInTheDocument();
    expect(screen.getByText("Juan Pérez")).toBeInTheDocument();
    expect(screen.getByText("1020345")).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "Cara de Juan Pérez" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Documento de Ana Ruiz" })).toBeInTheDocument();
  });

  it("aprueba después de confirmar y avisa si hay documentos repetidos", async () => {
    api.inscripcion = inscripcion({
      alertas: [
        {
          persona_id: 1,
          tipo: "DOCUMENTO_REPETIDO",
          otra_inscripcion_id: 8,
          mensaje: "Juan Pérez: el documento 1020345 también está en «Águilas» (Infantil masculino), a nombre de Pedro Ruiz.",
        },
      ],
    });
    api.aprobar.mockImplementation(async () => {
      api.inscripcion = { ...api.inscripcion, estado: "APROBADA", equipo_id: 30 };
      return api.inscripcion;
    });
    const user = userEvent.setup();
    app();
    expect(await screen.findByText(/también está en «Águilas»/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver ese equipo" })).toHaveAttribute("href", "/admin/inscripciones/8");

    await user.click(screen.getByRole("button", { name: "Aprobar equipo" }));
    const dialogo = screen.getByRole("dialog", { name: "¿Aprobar Halcones?" });
    expect(within(dialogo).getByText(/hay 1 documento que también aparece en otro equipo/)).toBeInTheDocument();
    await user.click(within(dialogo).getByRole("button", { name: "Sí, aprobar" }));

    await waitFor(() => expect(api.aprobar).toHaveBeenCalledWith(5));
    expect(await screen.findByText("Halcones ya es un equipo del torneo.")).toBeInTheDocument();
    expect(screen.getByText(/Aprobada: el equipo ya está en el torneo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar equipo" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Avisarle por WhatsApp que quedó aprobada/ })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/573001234567"),
    );
  });

  it("marca personas y las devuelve al entrenador con sus notas", async () => {
    api.observar.mockImplementation(async () => {
      api.inscripcion = { ...api.inscripcion, estado: "OBSERVADA", editable: true };
      return api.inscripcion;
    });
    const user = userEvent.setup();
    app();
    const tarjeta = (await screen.findByText("Ana Ruiz")).closest("li") as HTMLElement;
    await user.click(within(tarjeta).getByRole("button", { name: "Marcar para corregir" }));

    // Sin escribir qué corregir no deja devolverla.
    await user.click(screen.getByRole("button", { name: "Pedir corrección (1)" }));
    let dialogo = screen.getByRole("dialog", { name: "Pedir corrección al entrenador" });
    await user.click(within(dialogo).getByRole("button", { name: "Devolver al entrenador" }));
    expect(within(dialogo).getByText("Escribe qué debe corregir Ana Ruiz.")).toBeInTheDocument();
    expect(api.observar).not.toHaveBeenCalled();
    await user.click(within(dialogo).getByRole("button", { name: "Cancelar" }));

    await user.type(within(tarjeta).getByLabelText("¿Qué debe corregir de Ana Ruiz?"), "Documento borroso");
    await user.click(screen.getByRole("button", { name: "Pedir corrección (1)" }));
    dialogo = screen.getByRole("dialog", { name: "Pedir corrección al entrenador" });
    await user.type(within(dialogo).getByLabelText(/Mensaje general/), "Revisa las fotos.");
    await user.click(within(dialogo).getByRole("button", { name: "Devolver al entrenador" }));

    await waitFor(() =>
      expect(api.observar).toHaveBeenCalledWith(5, {
        observacion: "Revisa las fotos.",
        personas: [{ id: 2, observacion: "Documento borroso" }],
      }),
    );
    expect(await screen.findByText(/volvió al entrenador para que la corrija/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Llenar a nombre del entrenador" })).toHaveAttribute(
      "href",
      "/admin/inscripciones/5/llenar?paso=jugadores",
    );
  });

  it("una sin enviar no se aprueba, pero se puede llenar a nombre del entrenador", async () => {
    api.inscripcion = inscripcion({ estado: "BORRADOR", editable: true, faltantes: ["Faltan los datos del entrenador."] });
    app();
    expect(await screen.findByText("El entrenador todavía no la ha enviado.")).toBeInTheDocument();
    expect(screen.getByText("Faltan los datos del entrenador.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar equipo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar para corregir" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Llenar a nombre del entrenador" })).toBeInTheDocument();
  });

  it("el organizador le pone clave nueva al entrenador que la olvidó", async () => {
    api.clave.mockResolvedValue({});
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "¿Olvidó su clave? Ponerle una nueva" }));
    const dialogo = await screen.findByRole("dialog");
    await user.type(within(dialogo).getByLabelText(/Clave nueva/), "nueva-clave-9");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar clave" }));
    await waitFor(() => expect(api.clave).toHaveBeenCalledWith(api.inscripcion.delegado_id, "nueva-clave-9"));
    expect(await screen.findByText(/Clave cambiada/)).toBeInTheDocument();
  });
});

