import { describe, expect, it, vi } from "vitest";
import { client } from "./client";
import { importacionApi } from "./importacionApi";

describe("importacionApi", () => {
  it("manda el archivo como multipart, no como JSON", async () => {
    const post = vi.spyOn(client, "post").mockResolvedValue({ data: { data: {} } });
    const archivo = new File(["x"], "nomina.xlsx");

    await importacionApi.revisar(archivo);
    await importacionApi.confirmar(archivo);

    const [url, datos, config] = post.mock.calls[0];
    expect(url).toBe("/importar");
    expect(datos).toBeInstanceOf(FormData);
    expect((datos as FormData).get("archivo")).toBe(archivo);
    expect(config?.headers).toEqual({ "Content-Type": "multipart/form-data" });
    expect(post.mock.calls[1][0]).toBe("/importar?confirmar=1");
    post.mockRestore();
  });
});
