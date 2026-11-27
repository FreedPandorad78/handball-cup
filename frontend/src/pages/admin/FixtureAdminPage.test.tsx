import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { CategoriaFixture, PlanFixture } from "../../api/fixtureApi";

const api = vi.hoisted(() => ({
  estado: vi.fn(),
  guardarGrupos: vi.fn(),
  previsualizar: vi.fn(),
  generar: vi.fn(),
  borrar: vi.fn(),
}));
vi.mock("../../api/fixtureApi", () => ({ fixtureApi: api }));
const sitio = vi.hoisted(() => ({ ajustes: null as unknown, guardar: vi.fn() }));
vi.mock("../../api/sitioApi", () => ({
  sitioApi: { ajustesFixture: vi.fn(async () => sitio.ajustes), guardarAjustesFixture: sitio.guardar },
}));
// El calendario del paso 4 lee los partidos (aquí no hay ninguno).
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: vi.fn(async () => []), update: vi.fn() } }));

import { FixtureAdminPage } from "./FixtureAdminPage";

const equipos = (n: number, grupo = "A") =>
  ["Halcones", "Leones", "Pumas", "Tigres", "Zorros"].slice(0, n).map((nombre, i) => ({ id: i + 1, nombre, grupo }));

const cat = (over: Partial<CategoriaFixture>): CategoriaFixture => ({
  categoria: "CADETE_MASCULINO",
  equipos: [],
  partidos_grupos: 0,
  partidos_jugados: 0,
  ...over,
});

const PLAN: PlanFixture = {
  errores: [],
  avisos: [],
  resumen: [{ categoria: "CADETE_MASCULINO", grupo: "A", equipos: 2, partidos: 1, jornadas: 1 }],
  partidos: [
    {
      categoria: "CADETE_MASCULINO",
      grupo: "A",
      jornada: 1,
      local: { id: 1, nombre: "Halcones" },
      visitante: { id: 2, nombre: "Leones" },
      fecha: "2026-12-16",
      hora: "08:00",
      cancha: "Coliseo Hermano Gumer",
    },
  ],
  sin_lugar: [],
};

function app() {
  return render(
    <MemoryRouter>
      <FixtureAdminPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  for (const f of Object.values(api)) f.mockReset();
  api.estado.mockResolvedValue([
    cat({ equipos: equipos(2) }),
    cat({ categoria: "CADETE_FEMENINO", equipos: equipos(1) }),
    cat({ categoria: "INFANTIL_MASCULINO", equipos: equipos(3), partidos_grupos: 3 }),
    cat({ categoria: "INFANTIL_FEMENINO" }),
  ]);
});

describe("FixtureAdminPage", () => {
  it("muestra el estado de cada categoría", async () => {
    app();
    expect(await screen.findByText(/Ya tiene fixture: 3 partidos/)).toBeInTheDocument();
    expect(screen.getByText(/Con un solo equipo no hay partidos/)).toBeInTheDocument();
    expect(screen.getByText("Todavía no hay equipos aprobados.")).toBeInTheDocument();
    // Solo la categoría lista para generar aparece en el paso 3.
    const paso3 = screen.getByRole("group", { name: "Categorías que entran" });
    expect(within(paso3).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(paso3).getByLabelText("Cadete Masculino")).toBeChecked();
  });

  it("vista previa y después crea los partidos con la configuración", async () => {
    api.previsualizar.mockResolvedValue(PLAN);
    api.generar.mockResolvedValue({ creados: 1 });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Ver cómo queda" }));
    expect(await screen.findByText(/Halcones/, { selector: "p" })).toBeInTheDocument();
    const config = api.previsualizar.mock.calls[0][0];
    expect(config.categorias).toEqual(["CADETE_MASCULINO"]);
    expect(config.canchas).toEqual(["Coliseo Hermano Gumer", "Cancha Hermano Gumer"]);

    await user.click(screen.getByRole("button", { name: "Crear los 1 partidos" }));
    await user.click(await screen.findByRole("button", { name: "Sí, crear el fixture" }));
    await waitFor(() => expect(api.generar).toHaveBeenCalledWith(config));
    expect(await screen.findByText(/Listo: se crearon 1 partidos\./)).toBeInTheDocument();
  });

  it("cambiar un ajuste borra la vista previa vieja y se recuerda", async () => {
    api.previsualizar.mockResolvedValue(PLAN);
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Ver cómo queda" }));
    expect(await screen.findByRole("button", { name: /Crear los/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Jueves 17 de diciembre/ }));
    expect(screen.queryByRole("button", { name: /Crear los/ })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("mhc_fixture_ajustes")!).dias_sin_partidos).toEqual(["2026-12-17"]);
  });

  it("si no cabe no deja crear", async () => {
    api.previsualizar.mockResolvedValue({
      ...PLAN,
      avisos: ["1 partido(s) no caben en los días y horarios elegidos."],
      sin_lugar: [PLAN.partidos[0]],
    });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Ver cómo queda" }));
    expect(await screen.findByText(/no caben/)).toBeInTheDocument();
    expect(screen.getByText("Sin lugar en el calendario")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Crear los/ })).not.toBeInTheDocument();
  });

  it("los errores de la configuración se marcan en su campo", async () => {
    const { AxiosError } = await import("axios");
    const err = new AxiosError("422");
    // @ts-expect-error respuesta mínima para el test
    err.response = { status: 422, data: { error: { message: "Datos inválidos", details: { canchas: "Escribe al menos una cancha." } } } };
    api.previsualizar.mockRejectedValue(err);
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Ver cómo queda" }));
    expect(await screen.findByText("Escribe al menos una cancha.")).toBeInTheDocument();
  });

  it("sortea y guarda los grupos", async () => {
    api.estado.mockResolvedValue([cat({ equipos: equipos(4) })]);
    api.guardarGrupos.mockImplementation(async (_c: string, grupos: Record<number, string>) => [
      cat({ equipos: equipos(4).map((e) => ({ ...e, grupo: grupos[e.id] })) }),
    ]);
    const user = userEvent.setup();
    app();
    await user.selectOptions(await screen.findByLabelText("¿Cuántos grupos?"), "2");
    await user.click(screen.getByRole("button", { name: "Guardar grupos" }));
    await waitFor(() => expect(api.guardarGrupos).toHaveBeenCalled());
    const grupos = api.guardarGrupos.mock.calls[0][1] as Record<number, string>;
    expect(Object.values(grupos).sort()).toEqual(["A", "A", "B", "B"]);
    expect(await screen.findByText("Grupos de Cadete Masculino guardados.")).toBeInTheDocument();
  });

  it("no deja guardar un grupo de un solo equipo", async () => {
    api.estado.mockResolvedValue([cat({ equipos: equipos(4) })]);
    const user = userEvent.setup();
    app();
    await user.selectOptions(await screen.findByLabelText("¿Cuántos grupos?"), "2");
    // Toca un equipo y luego el grupo: todos al A menos uno.
    const moverA = async (nombre: string, letra: string) => {
      const grupo = screen.getByRole("region", { name: `Grupo ${letra}` });
      if (within(grupo).queryByRole("button", { name: new RegExp(nombre) })) return; // ya está ahí
      await user.click(screen.getByRole("button", { name: new RegExp(nombre) }));
      await user.click(within(grupo).getByRole("button", { name: "Mover aquí" }));
    };
    for (const nombre of ["Halcones", "Leones", "Pumas", "Tigres"]) await moverA(nombre, "A");
    // Igual que al principio (todos en A): avisa el grupo vacío y no hay nada que guardar.
    expect(screen.getByRole("status")).toHaveTextContent("El grupo B está vacío");
    await moverA("Tigres", "B");
    expect(screen.getByRole("alert")).toHaveTextContent("El grupo B tiene un solo equipo");
    expect(screen.getByRole("button", { name: "Guardar grupos" })).toBeDisabled();
  });

  it("mover un equipo a otro grupo se guarda tal cual", async () => {
    api.estado.mockResolvedValue([cat({ equipos: equipos(4).map((e, i) => ({ ...e, grupo: i < 2 ? "A" : "B" })) })]);
    api.guardarGrupos.mockResolvedValue([cat({ equipos: equipos(4) })]);
    const user = userEvent.setup();
    app();
    // Halcones (A) se cambia con Pumas (B): dos movimientos.
    await user.click(await screen.findByRole("button", { name: /Halcones/ }));
    expect(screen.getByText("Ahora toca el grupo al que va Halcones.")).toBeInTheDocument();
    await user.click(within(screen.getByRole("region", { name: "Grupo B" })).getByRole("button", { name: "Mover aquí" }));
    await user.click(screen.getByRole("button", { name: /Pumas/ }));
    await user.click(within(screen.getByRole("region", { name: "Grupo A" })).getByRole("button", { name: "Mover aquí" }));
    await user.click(screen.getByRole("button", { name: "Guardar grupos" }));
    await waitFor(() => expect(api.guardarGrupos).toHaveBeenCalledWith("CADETE_MASCULINO", { 1: "B", 2: "A", 3: "A", 4: "B" }));
  });

  it("borra un fixture sin jugar tras confirmar", async () => {
    api.borrar.mockResolvedValue({ borrados: 3 });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Borrar este fixture para rehacerlo" }));
    await user.click(await screen.findByRole("button", { name: "Sí, borrar" }));
    await waitFor(() => expect(api.borrar).toHaveBeenCalledWith("INFANTIL_MASCULINO"));
    expect(await screen.findByText("Se borraron 3 partidos.")).toBeInTheDocument();
  });

  it("los ajustes del fixture vienen del servidor (los comparten los organizadores)", async () => {
    sitio.ajustes = { canchas: ["Coliseo Central"], minutos_por_partido: 90 };
    app();
    expect(await screen.findByDisplayValue("Coliseo Central")).toBeInTheDocument();
    expect(screen.getByText(/se comparten con los demás organizadores/)).toBeInTheDocument();
    sitio.ajustes = null;
  });

  it("al cambiar un ajuste se guarda en el servidor", async () => {
    sitio.guardar.mockResolvedValue(undefined);
    const user = userEvent.setup();
    app();
    const cancha = await screen.findByDisplayValue("Coliseo Hermano Gumer");
    await user.clear(cancha);
    await user.type(cancha, "Coliseo Norte");
    await waitFor(() => expect(sitio.guardar).toHaveBeenCalled(), { timeout: 3000 });
    expect(sitio.guardar.mock.calls[sitio.guardar.mock.calls.length - 1][0].canchas[0]).toBe("Coliseo Norte");
    expect(await screen.findByText(/los demás organizadores ven estos mismos ajustes/)).toBeInTheDocument();
  });
});

