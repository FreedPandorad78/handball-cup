import { useId, useMemo, type ChangeEvent } from "react";
import { aniosDeNacimiento, MESES, type PartesFecha } from "../../lib/inscripcion";

const CLASE_SELECT =
  "min-h-[44px] w-full rounded-lg border bg-white px-2 py-2 text-base text-navy outline-none " +
  "transition-colors focus:border-gold focus:ring-2 focus:ring-gold/30 sm:text-sm";

/** Fecha de nacimiento con tres listas: día, mes y año. */
export function FechaNacimiento({
  valor,
  onChange,
  error,
}: {
  valor: PartesFecha;
  onChange: (valor: PartesFecha) => void;
  error?: string;
}) {
  const id = useId();
  const anios = useMemo(() => aniosDeNacimiento(), []);
  const borde = error ? "border-red-400" : "border-navy/15";
  const cambiar = (campo: keyof PartesFecha) => (e: ChangeEvent<HTMLSelectElement>) =>
    onChange({ ...valor, [campo]: e.target.value });

  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium text-navy">Fecha de nacimiento</legend>
      <div className="grid grid-cols-[1fr_1.6fr_1.3fr] gap-2">
        <select
          aria-label="Día"
          className={`${CLASE_SELECT} ${borde}`}
          value={valor.dia}
          onChange={cambiar("dia")}
        >
          <option value="">Día</option>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i + 1} value={String(i + 1)}>
              {i + 1}
            </option>
          ))}
        </select>
        <select
          aria-label="Mes"
          className={`${CLASE_SELECT} ${borde}`}
          value={valor.mes}
          onChange={cambiar("mes")}
        >
          <option value="">Mes</option>
          {MESES.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label="Año"
          className={`${CLASE_SELECT} ${borde}`}
          value={valor.anio}
          onChange={cambiar("anio")}
        >
          <option value="">Año</option>
          {anios.map((a) => (
            <option key={a} value={String(a)}>
              {a}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <span id={`${id}-error`} className="text-xs text-red-600">
          {error}
        </span>
      )}
    </fieldset>
  );
}
