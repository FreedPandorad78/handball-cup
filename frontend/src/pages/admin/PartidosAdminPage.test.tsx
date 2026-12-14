import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Equipo, Partido } from "../../api/types";

const equipo = (id: number, nombre: string, categoria: Equipo["categoria"]): Equipo => ({
  id,
  nombre,
  logo_url: null,
  categoria,
  grupo: "A",
  anio_edicion: null,
  created_at: null,
  updated_at: null,
});

const EQUIPOS = [
  equipo(1, "Tigres", "CADETE_MASCULINO"),
  equipo(2, "Leones", "CADETE_MASCULINO"),
  equipo(3, "Águilas", "CADETE_MASCULINO"),
  equipo(4, "Panteras", "INFANTIL_FEMENINO"),
  equipo(5, "Gacelas", "INFANTIL_FEMENINO"),
];

const partido = (over: Partial<Partido>): Partido =>
  ({
    id: 10,
    equipo_local_id: 4,
    equipo_visitante_id: 5,
    equipo_local: EQUIPOS[3],
    equipo_visitante: EQUIPOS[4],
    fecha: "2026-12-05",
    hora: "09:00:00",
    cancha: "Coliseo",
    estado: "PROGRAMADO",
    goles_local: 0,
    goles_visitante: 0,
    marcador_visible: true,
    goles_local_t1: null,
    goles_visitante_t1: null,
    categoria: "INFANTIL_FEMENINO",
    grupo: "A",
    fase: "GRUPOS",
    duracion_tiempo: 30,
    tiempo_actual: null,
    etapa: "PRIMER_TIEMPO",
    minuto_maximo: 30,
    planillero_nombre: null,
    planilleros: [],
    observaciones: null,
    arbitros: [],
    created_at: null,
    updated_at: null,
    ...over,
  }) as Partido;

const api = vi.hoisted(() => ({
  partidos: [] as Partido[],
  update: vi.fn(),
  // Sesión simulada: ADMIN por defecto; un test la cambia a ORGANIZADOR.
  isAdmin: true,
}));

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ isAdmin: api.isAdmin }),
}));

vi.mock("../../api/partidosApi", () => ({
  partidosApi: {
    list: vi.fn(async () => api.partidos),
    update: api.update,
    create: vi.fn(),
    remove: vi.fn(),
    iniciar: vi.fn(),
    reabrir: vi.fn(),
    acta: vi.fn(),
  },
}));

vi.mock("../../api/equiposApi", () => ({
  equiposApi: {
    list: vi.fn(async () => EQUIPOS),
    // Respuesta con retardo: es justo la ventana en la que antes se perdían
    // los equipos al abrir "Editar".
    elegibles: vi.fn(
      (categoria: string) =>
        new Promise((r) =>
          setTimeout(() => r(EQUIPOS.filter((e) => e.categoria === categoria)), 30),
        ),
    ),
  },
}));

vi.mock("../../api/planillerosApi", () => ({
  planillerosApi: { list: vi.fn(async () => []), asignarMesa: vi.fn() },
}));
vi.mock("../../api/jugadoresApi", () => ({
  jugadoresApi: { list: vi.fn(async () => []) },
}));

import { PartidosAdminPage } from "./PartidosAdminPage";

const pagina = () =>
  render(
    <MemoryRouter>
      <PartidosAdminPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  api.isAdmin = true;
  api.update.mockReset();
  api.update.mockImplementation(async (_id: number, input: Partial<Partido>) => ({
    ...api.partidos[0],
    ...input,
  }));
});

describe("PartidosAdminPage · editar", () => {
  it("al editar un partido de otra categoría, los equipos no se borran solos", async () => {
    api.partidos = [partido({})];
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });

    // Esperar a que lleguen los equipos elegibles de Infantil Femenino.
    await waitFor(() =>
      expect(within(dialogo).getByText(/2 equipos inscritos/)).toBeInTheDocument(),
    );
    expect(within(dialogo).getByText("Panteras")).toBeInTheDocument();
    expect(within(dialogo).getByText("Gacelas")).toBeInTheDocument();

    await user.click(within(dialogo).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update).toHaveBeenCalledWith(
      10,
      expect.objectContaining({
        equipo_local_id: 4,
        equipo_visitante_id: 5,
        hora: "09:00",
        categoria: "INFANTIL_FEMENINO",
      }),
    );
  });

  it("con el partido en curso solo envía fecha, hora, cancha y fase", async () => {
    api.partidos = [partido({ estado: "EN_CURSO" })];
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });
    expect(within(dialogo).getByText(/ya empezó/)).toBeInTheDocument();
    expect(within(dialogo).getByLabelText("Categoría")).toBeDisabled();

    const cancha = within(dialogo).getByLabelText("Cancha");
    await user.clear(cancha);
    await user.type(cancha, "Cancha 2");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0][1]).toEqual({
      fecha: "2026-12-05",
      hora: "09:00",
      cancha: "Cancha 2",
      fase: "GRUPOS",
    });
  });
});

describe("PartidosAdminPage · minutos de cada tiempo", () => {
  it("se cambian antes de iniciar y viajan al guardar", async () => {
    api.partidos = [partido({ duracion_tiempo: 30 })];
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });
    const campo = within(dialogo).getByLabelText("Minutos de cada tiempo");
    expect(campo).toHaveValue(30);
    await user.clear(campo);
    await user.type(campo, "25");
    expect(within(dialogo).getByText(/Referencia: partido de 50 minutos/)).toBeInTheDocument();
    await waitFor(() => expect(within(dialogo).getByText(/2 equipos inscritos/)).toBeInTheDocument());
    await user.click(within(dialogo).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0][1]).toEqual(expect.objectContaining({ duracion_tiempo: 25 }));
  });

  it("no deja guardar un valor fuera de rango", async () => {
    api.partidos = [partido({})];
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });
    const campo = within(dialogo).getByLabelText("Minutos de cada tiempo");
    await user.clear(campo);
    await user.type(campo, "90");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar cambios" }));
    // Lo frena el propio campo (máximo 45) antes de enviar.
    expect(campo).toBeInvalid();
    await new Promise((r) => setTimeout(r, 50));
    expect(api.update).not.toHaveBeenCalled();
  });

  it("con el partido en curso el campo queda bloqueado", async () => {
    api.partidos = [partido({ estado: "EN_CURSO" })];
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });
    expect(within(dialogo).getByLabelText("Minutos de cada tiempo")).toBeDisabled();
    expect(within(dialogo).getByText(/los minutos de cada tiempo no se cambian/)).toBeInTheDocument();
  });
});

describe("PartidosAdminPage · filtros", () => {
  it("filtra por estado y por búsqueda sin tildes", async () => {
    api.partidos = [
      partido({ id: 1, estado: "FINALIZADO" }),
      partido({
        id: 2,
        equipo_local_id: 1,
        equipo_visitante_id: 3,
        categoria: "CADETE_MASCULINO",
      }),
    ];
    const user = userEvent.setup();
    pagina();
    expect(await screen.findByText(/2 partidos/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Estado"), "PROGRAMADO");
    expect(screen.getByText("Mostrando 1 de 2 partidos")).toBeInTheDocument();
    expect(screen.getByText(/Tigres/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Estado"), "");
    await user.type(screen.getByLabelText("Buscar equipo o cancha"), "aguilas");
    expect(screen.getByText("Mostrando 1 de 2 partidos")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Buscar equipo o cancha"));
    await user.type(screen.getByLabelText("Buscar equipo o cancha"), "zzz");
    expect(screen.getByText("Ningún partido coincide")).toBeInTheDocument();
  });
});

describe("PartidosAdminPage · permisos", () => {
  it("el admin ve «Reabrir acta» en un partido finalizado", async () => {
    api.partidos = [partido({ estado: "FINALIZADO" })];
    pagina();
    expect(await screen.findByRole("button", { name: "Reabrir acta" })).toBeInTheDocument();
  });

  it("el organizador no ve «Reabrir acta» (es solo del admin)", async () => {
    api.isAdmin = false;
    api.partidos = [partido({ estado: "FINALIZADO" })];
    pagina();
    expect(await screen.findByRole("link", { name: "Ver detalle" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reabrir acta" })).not.toBeInTheDocument();
  });
});

describe("PartidosAdminPage · fase final", () => {
  it("en la fase final no pide grupo y ofrece equipos de cualquier grupo", async () => {
    api.partidos = [partido({})];
    const { equiposApi } = await import("../../api/equiposApi");
    const user = userEvent.setup();
    pagina();
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar partido" });
    expect(within(dialogo).getByLabelText("Grupo")).toBeInTheDocument();
    await user.selectOptions(within(dialogo).getByLabelText("Fase"), "FINAL");
    expect(within(dialogo).queryByLabelText("Grupo")).not.toBeInTheDocument();
    expect(within(dialogo).getByText(/Fase final: elige equipos de cualquier grupo/)).toBeInTheDocument();
    // Pide los elegibles de la categoría, sin grupo.
    await waitFor(() =>
      expect(vi.mocked(equiposApi.elegibles)).toHaveBeenLastCalledWith("INFANTIL_FEMENINO", undefined),
    );
  });
});
