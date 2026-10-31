import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Input } from "./Input";
import { Select } from "./Select";

// Con menos de 16 px, Safari del iPhone amplía la página al enfocar el campo.
describe("campos de formulario en el celular", () => {
  it("usan 16 px en el celular y 14 px desde tablet", () => {
    render(
      <>
        <Input label="Usuario" />
        <Select label="Categoría" options={[{ value: "a", label: "A" }]} />
      </>,
    );
    for (const campo of [screen.getByLabelText("Usuario"), screen.getByLabelText("Categoría")]) {
      expect(campo).toHaveClass("text-base", "sm:text-sm");
      expect(campo).not.toHaveClass("text-sm");
    }
  });
});
