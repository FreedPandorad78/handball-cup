import { afterEach, describe, expect, it, vi } from "vitest";
import { client } from "./client";
import { reportesApi } from "./reportesApi";

describe("reportesApi", () => {
  afterEach(() => vi.restoreAllMocks());

  it("baja el Excel como archivo y lo guarda con el nombre que manda el servidor", async () => {
    const get = vi.spyOn(client, "get").mockResolvedValue({
      data: new Blob(["x"]),
      headers: { "content-disposition": 'attachment; filename="medellin-handball-cup-2026-12-16.xlsx"' },
    });
    URL.createObjectURL = vi.fn(() => "blob:excel");
    URL.revokeObjectURL = vi.fn();
    const descargas: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(this.download);
    });

    await reportesApi.descargarTorneo("CADETE_FEMENINO");

    const [url, config] = get.mock.calls[0];
    expect(url).toBe("/reportes/torneo.xlsx");
    expect(config).toMatchObject({ params: { categoria: "CADETE_FEMENINO" }, responseType: "blob" });
    expect(descargas).toEqual(["medellin-handball-cup-2026-12-16.xlsx"]);
  });

  it("sin categoría no manda el filtro, y sin nombre usa uno razonable", async () => {
    const get = vi.spyOn(client, "get").mockResolvedValue({ data: new Blob(["x"]), headers: {} });
    URL.createObjectURL = vi.fn(() => "blob:excel");
    URL.revokeObjectURL = vi.fn();
    const descargas: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(this.download);
    });

    await reportesApi.descargarTorneo("");

    expect(get.mock.calls[0][1]).toMatchObject({ params: undefined });
    expect(descargas).toEqual(["medellin-handball-cup.xlsx"]);
  });
});
