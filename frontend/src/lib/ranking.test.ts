import { describe, expect, it } from "vitest";
import { puestosConEmpate } from "./ranking";

const goles = (...g: number[]) => g.map((n) => ({ goles: n }));

describe("puestosConEmpate", () => {
  it("los empatados comparten puesto y el siguiente salta", () => {
    expect(puestosConEmpate(goles(21, 20, 20, 19, 18, 18), (g) => g.goles)).toEqual([
      1, 2, 2, 4, 5, 5,
    ]);
  });

  it("sin empates numera 1..n", () => {
    expect(puestosConEmpate(goles(5, 4, 3), (g) => g.goles)).toEqual([1, 2, 3]);
  });

  it("todos empatados quedan primeros", () => {
    expect(puestosConEmpate(goles(7, 7, 7), (g) => g.goles)).toEqual([1, 1, 1]);
  });

  it("lista vacía", () => {
    expect(puestosConEmpate([], () => 0)).toEqual([]);
  });
});
