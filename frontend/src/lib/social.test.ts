import { describe, expect, it } from "vitest";
import { CANAL_YOUTUBE, armarRedes } from "./social";

describe("redes", () => {
  it("sin nada en el panel, YouTube apunta al canal del torneo", () => {
    const yt = armarRedes({}).find((r) => r.key === "youtube");
    expect(yt?.url).toBe(CANAL_YOUTUBE);
    expect(yt?.handle).toBe("@ClubDeportivoCorazonistadeMede");
  });

  it("lo que se guarde en el panel manda", () => {
    const yt = armarRedes({ youtube: "https://www.youtube.com/@otro" }).find((r) => r.key === "youtube");
    expect(yt?.url).toBe("https://www.youtube.com/@otro");
  });
});
