import type { InputHTMLAttributes } from "react";
import { useId } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  /** Texto de ayuda bajo el campo (se oculta mientras hay error). */
  ayuda?: string;
}

// Los campos van con 16 px en el celular (text-base) y 14 px desde `sm`: con
// menos de 16 px, Safari del iPhone amplía la página al tocar el campo y la deja
// ampliada (pasaba al entrar por el login). Lo mismo en Select y SearchableSelect.
export function Input({ label, error, ayuda, className = "", ...rest }: InputProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <input
        id={id}
        className={`rounded-lg border bg-white px-3 py-2 text-base text-navy outline-none sm:text-sm transition-colors focus:border-gold focus:ring-2 focus:ring-gold/30 ${
          error ? "border-red-400" : "border-navy/15"
        } ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      {error && <span className="text-xs text-red-600">{error}</span>}
      {ayuda && !error && <span className="text-xs text-navy/60">{ayuda}</span>}
    </div>
  );
}
