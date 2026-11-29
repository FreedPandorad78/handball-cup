import { useId, useState, type InputHTMLAttributes } from "react";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  error?: string;
  ayuda?: string;
}

/**
 * Contraseña con botón para verla. En el celular es fácil equivocarse al
 * escribirla a ciegas, y quien se equivoca al crearla queda sin poder entrar.
 */
export function PasswordInput({ label, error, ayuda, className = "", ...rest }: PasswordInputProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={`w-full rounded-lg border bg-white py-2 pl-3 pr-20 text-base text-navy outline-none transition-colors focus:border-gold focus:ring-2 focus:ring-gold/30 sm:text-sm ${
            error ? "border-red-400" : "border-navy/15"
          } ${className}`}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-xs font-semibold text-navy/70 hover:text-navy"
          aria-pressed={visible}
        >
          {visible ? "Ocultar" : "Ver"}
        </button>
      </div>
      {ayuda && !error && <span className="text-xs text-navy/60">{ayuda}</span>}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
