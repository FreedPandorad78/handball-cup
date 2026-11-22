import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Inscripcion, Persona, PersonaInput } from "../../api/inscripcionesApi";

// API falsa con estado: lo que se agrega aparece en el siguiente `get`.
const api = vi.hoisted(() => ({
  inscripcion: null as unknown as Inscripcion,
  agregarPersona: vi.fn(),
  enviar: vi.fn(),
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    get: vi.fn(async () => structuredClone(api.inscripcion)),
    agregarPersona: api.agregarPersona,
    enviar: api.enviar,
    actualizarPersona: vi.fn(),
    eliminarPersona: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    subirFoto: vi.fn(),
    verFoto: vi.fn(async () => new Blob(["x"], { type: "image/jpeg" })),
  },
}));

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ username: "luis@gmail.com", logout: vi.fn() }),
}));

import { InscripcionEquipoPage } from "./InscripcionEquipoPage";

let siguienteId = 100;

const persona = (over: Partial<Persona>): Persona => ({
  id: siguienteId++,
  inscripcion_id: 1,
  tipo: "JUGADOR",
  nombre: "Jugador",
  numero_camiseta: 1,
  tipo_documento: "TI",
  numero_documento: "1000",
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
    id: 1,
    delegado_id: 1,
    delegado_nombre: "Luis Gómez",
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
    faltantes: ["Inscribe al menos 7 jugadores (llevas 0).", "Faltan los datos del entrenador."],
    politica_version: null,
    politica_aceptada_at: null,
    enviada_at: null,
    revisada_at: null,
    created_at: null,
    updated_at: null,
    personas: [],
    ...over,
  };
}

function app(paso = "jugadores") {
  return render(
    <MemoryRouter initialEntries={[`/entrenador/equipos/1?paso=${paso}`]}>
      <Routes>
        <Route path="/entrenador/equipos/:id" element={<InscripcionEquipoPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  // jsdom no implementa el scroll; la página sube al cambiar de paso.
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  api.inscripcion = inscripcion();
  api.agregarPersona.mockReset();
  api.agregarPersona.mockImplementation(async (_id: number, datos: PersonaInput) => {
    const nueva = persona({ ...datos, tiene_foto_cara: false, tiene_foto_documento: false } as Partial<Persona>);
    api.inscripcion.personas.push(nueva);
    return nueva;
  });
  api.enviar.mockReset();
});

async function llenarJugador(
  user: ReturnType<typeof userEvent.setup>,
  { dia = "20", mes = "5", camiseta = "9" } = {},
) {
  const dialogo = screen.getByRole("dialog", { name: "Agregar jugador" });
  await user.type(within(dialogo).getByLabelText("Nombre completo"), "Juan Pérez");
  await user.type(within(dialogo).getByLabelText("Camiseta"), camiseta);
  await user.selectOptions(within(dialogo).getByLabelText("Tipo de documento"), "TI");
  await user.type(within(dialogo).getByLabelText("Número del documento"), "1.020.345");
  await user.selectOptions(within(dialogo).getByLabelText("Día"), dia);
  await user.selectOptions(within(dialogo).getByLabelText("Mes"), mes);
  await user.selectOptions(within(dialogo).getByLabelText("Año"), "2011");
  return dialogo;
}

describe("InscripcionEquipoPage", () => {
  it("agrega un jugador y enseguida pide sus fotos", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Agregar jugador" }));
    const dialogo = await llenarJugador(user);
    await user.click(within(dialogo).getByRole("button", { name: "Guardar y seguir con las fotos" }));

    await waitFor(() => expect(api.agregarPersona).toHaveBeenCalledTimes(1));
    expect(api.agregarPersona).toHaveBeenCalledWith(1, {
      tipo: "JUGADOR",
      nombre: "Juan Pérez",
      numero_camiseta: 9,
      tipo_documento: "TI",
      numero_documento: "1.020.345",
      fecha_nacimiento: "2011-05-20",
    });
    const fotos = await screen.findByRole("dialog", { name: "Fotos de Juan Pérez" });
    expect(within(fotos).getByLabelText(/Tomar o elegir foto de la cara/)).toBeInTheDocument();
    expect(within(fotos).getByLabelText(/Tomar o elegir foto del documento/)).toBeInTheDocument();
    // Y ya aparece en la lista de atrás, guardado.
    expect(screen.getByText("Juan Pérez")).toBeInTheDocument();
  });

  it("no deja guardar una fecha que no existe", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Agregar jugador" }));
    const dialogo = await llenarJugador(user, { dia: "31", mes: "2" });
    await user.click(within(dialogo).getByRole("button", { name: "Guardar y seguir con las fotos" }));
    expect(within(dialogo).getByText(/Esa fecha no existe/)).toBeInTheDocument();
    expect(api.agregarPersona).not.toHaveBeenCalled();
  });

  it("al nombre no le entran números y al documento colombiano no le entran letras", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Agregar jugador" }));
    const dialogo = screen.getByRole("dialog", { name: "Agregar jugador" });
    await user.type(within(dialogo).getByLabelText("Nombre completo"), "Juan3 Pérez");
    await user.selectOptions(within(dialogo).getByLabelText("Tipo de documento"), "TI");
    await user.type(within(dialogo).getByLabelText("Número del documento"), "10a20b345");
    expect(within(dialogo).getByLabelText("Nombre completo")).toHaveValue("Juan Pérez");
    expect(within(dialogo).getByLabelText("Número del documento")).toHaveValue("1020345");
  });

  it("pide nombre y apellido, y avisa si el documento no cuadra con su tipo", async () => {
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Agregar jugador" }));
    const dialogo = screen.getByRole("dialog", { name: "Agregar jugador" });
    await user.type(within(dialogo).getByLabelText("Nombre completo"), "Juan");
    await user.selectOptions(within(dialogo).getByLabelText("Tipo de documento"), "PASAPORTE");
    await user.type(within(dialogo).getByLabelText("Número del documento"), "AB123456");
    // Cambia a tarjeta de identidad con las letras ya escritas.
    await user.selectOptions(within(dialogo).getByLabelText("Tipo de documento"), "TI");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar y seguir con las fotos" }));
    expect(within(dialogo).getByText("Escribe el nombre y el apellido.")).toBeInTheDocument();
    expect(within(dialogo).getByText(/La tarjeta de identidad lleva solo números/)).toBeInTheDocument();
    expect(api.agregarPersona).not.toHaveBeenCalled();
  });

  it("avisa si la camiseta ya la tiene otro jugador", async () => {
    api.inscripcion = inscripcion({ personas: [persona({ nombre: "Otro", numero_camiseta: 9 })] });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "+ Agregar jugador" }));
    const dialogo = await llenarJugador(user, { camiseta: "9" });
    await user.click(within(dialogo).getByRole("button", { name: "Guardar y seguir con las fotos" }));
    expect(within(dialogo).getByText(/La camiseta 9 ya la tiene otro jugador/)).toBeInTheDocument();
    expect(api.agregarPersona).not.toHaveBeenCalled();
  });

  it("el entrenador encuentra su nombre ya escrito", async () => {
    const user = userEvent.setup();
    app("tecnico");
    await user.click(await screen.findByRole("button", { name: "+ Agregar mis datos" }));
    const dialogo = screen.getByRole("dialog", { name: "Tus datos de entrenador" });
    expect(within(dialogo).getByLabelText("Nombre completo")).toHaveValue("Luis Gómez");
    expect(within(dialogo).queryByLabelText("Camiseta")).not.toBeInTheDocument();
  });

  it("al revisar muestra lo que falta y no deja enviar", async () => {
    app("enviar");
    expect(await screen.findByText("Para poder enviarla todavía falta:")).toBeInTheDocument();
    expect(screen.getByText("Faltan los datos del entrenador.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar inscripción" })).not.toBeInTheDocument();
  });

  it("completa, exige la autorización y la envía", async () => {
    api.inscripcion = inscripcion({ faltantes: [], total_jugadores: 7 });
    api.enviar.mockImplementation(async () => {
      api.inscripcion = { ...api.inscripcion, estado: "ENVIADA", editable: false };
      return api.inscripcion;
    });
    const user = userEvent.setup();
    app("enviar");
    const boton = await screen.findByRole("button", { name: "Enviar inscripción" });
    expect(boton).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    await user.click(boton);

    expect(api.enviar).toHaveBeenCalledWith(1, true);
    expect(await screen.findByText("¡Inscripción enviada!")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Agregar jugador" })).not.toBeInTheDocument();
  });

  it("una enviada se ve pero no se edita", async () => {
    api.inscripcion = inscripcion({
      estado: "ENVIADA",
      editable: false,
      personas: [persona({ nombre: "Juan Pérez" })],
    });
    app("jugadores");
    expect(await screen.findByText("En revisión")).toBeInTheDocument();
    expect(screen.getByText("Juan Pérez")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Agregar jugador" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });

  it("una observada muestra lo que pidió corregir la organización", async () => {
    api.inscripcion = inscripcion({
      estado: "OBSERVADA",
      observacion: "La foto del documento de Juan no se lee.",
      personas: [persona({ nombre: "Juan Pérez", observacion: "Documento borroso" })],
    });
    app("jugadores");
    expect(await screen.findByText("La foto del documento de Juan no se lee.")).toBeInTheDocument();
    expect(screen.getByText("Documento borroso")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
  });
});
