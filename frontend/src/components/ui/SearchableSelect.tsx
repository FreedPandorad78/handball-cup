import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface SearchableOption {
  value: string;
  label: string;
  /** Texto secundario (categoría / grupo) para desambiguar nombres repetidos. */
  hint?: string;
}

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  /** Mensaje que explica por qué está deshabilitado. */
  disabledHint?: string;
  disabled?: boolean;
  error?: string;
  emptyMessage?: string;
}

/**
 * Select con buscador. Pensado para listas cortas ya filtradas: escribí para
 * acotar y elegí. Cierra al hacer clic fuera o con Escape.
 */
export function SearchableSelect({
  label,
  value,
  onChange,
  options,
  placeholder = "Selecciona…",
  disabledHint,
  disabled = false,
  error,
  emptyMessage = "Sin resultados",
}: Props) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const contenedor = useRef<HTMLDivElement>(null);

  const seleccionada = options.find((o) => o.value === value);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.hint ?? "").toLowerCase().includes(q),
    );
  }, [options, busqueda]);

  // Cerrar al hacer clic fuera.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  // Si la opción seleccionada deja de ser elegible, limpiar la selección.
  useEffect(() => {
    if (value && !options.some((o) => o.value === value)) onChange("");
  }, [options, value, onChange]);

  const abrir = () => {
    if (disabled) return;
    setBusqueda("");
    setAbierto(true);
  };

  return (
    <div className="flex flex-col gap-1" ref={contenedor}>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>

      <div className="relative">
        <button
          id={id}
          type="button"
          onClick={() => (abierto ? setAbierto(false) : abrir())}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={abierto}
          aria-invalid={Boolean(error)}
          className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm outline-none transition-colors focus:border-gold focus:ring-2 focus:ring-gold/30 disabled:cursor-not-allowed disabled:bg-navy/5 disabled:text-navy/40 ${
            error ? "border-red-400" : "border-navy/15"
          }`}
        >
          <span className="min-w-0 flex-1 truncate">
            {seleccionada ? (
              <>
                <span className="text-navy">{seleccionada.label}</span>
                {seleccionada.hint && (
                  <span className="ml-1.5 text-xs text-navy/50">
                    {seleccionada.hint}
                  </span>
                )}
              </>
            ) : (
              <span className="text-navy/40">
                {disabled && disabledHint ? disabledHint : placeholder}
              </span>
            )}
          </span>
          <span className="shrink-0 text-navy/40" aria-hidden="true">
            ▾
          </span>
        </button>

        {abierto && (
          <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-lg border border-navy/15 bg-white shadow-card">
            <input
              autoFocus
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  // Solo cierra la lista: sin esto, dentro de un formulario
                  // Escape cerraba también la ventana y se perdía lo escrito.
                  e.preventDefault();
                  e.stopPropagation();
                  setAbierto(false);
                }
              }}
              placeholder="Buscar…"
              aria-label={`Buscar ${label.toLowerCase()}`}
              className="w-full border-b border-navy/10 px-3 py-2 text-base text-navy outline-none placeholder:text-navy/40 sm:text-sm"
            />
            <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
              {filtradas.length === 0 ? (
                <li className="px-3 py-2 text-sm text-navy/50">{emptyMessage}</li>
              ) : (
                filtradas.map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={o.value === value}
                      onClick={() => {
                        onChange(o.value);
                        setAbierto(false);
                      }}
                      className={`flex min-h-[40px] w-full flex-col justify-center px-3 py-1.5 text-left text-sm transition-colors hover:bg-gold/10 ${
                        o.value === value ? "bg-gold/15 font-semibold" : ""
                      }`}
                    >
                      <span className="truncate text-navy">{o.label}</span>
                      {o.hint && (
                        <span className="truncate text-xs text-navy/50">
                          {o.hint}
                        </span>
                      )}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}
      </div>

      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
