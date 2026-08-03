import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "success";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Icono a la izquierda del texto (se oculta durante loading). */
  leftIcon?: ReactNode;
  /** Ocupa todo el ancho disponible. */
  fullWidth?: boolean;
  children?: ReactNode;
}

// Base: layout, tipografía, transición, focus accesible y feedback táctil.
const BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold " +
  "tracking-tight transition-all duration-150 ease-out select-none " +
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-cream active:scale-[0.98] " +
  "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none";

const VARIANTS: Record<ButtonVariant, string> = {
  // Acción principal: dorado sólido con leve sombra.
  primary:
    "bg-gold text-navy shadow-sm hover:bg-gold-dark hover:shadow-md " +
    "active:bg-gold-dark focus-visible:ring-gold",
  // Acción secundaria: navy sólido.
  secondary:
    "bg-navy text-cream shadow-sm hover:bg-navy/90 hover:shadow-md " +
    "active:bg-navy focus-visible:ring-navy",
  // Contorno: menor peso visual, sobre fondo claro.
  outline:
    "border border-navy/25 bg-transparent text-navy hover:bg-navy/5 " +
    "active:bg-navy/10 focus-visible:ring-navy",
  // Ghost: el menor peso visual.
  ghost:
    "bg-transparent text-navy hover:bg-navy/10 active:bg-navy/15 " +
    "focus-visible:ring-navy",
  // Destructivo: rojo sobrio, no chillón.
  danger:
    "bg-red-600 text-white shadow-sm hover:bg-red-700 hover:shadow-md " +
    "active:bg-red-700 focus-visible:ring-red-500",
  // Positivo: verde tierra (iniciar/guardar confirmado).
  success:
    "bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 hover:shadow-md " +
    "active:bg-emerald-700 focus-visible:ring-emerald-500",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-[40px] px-3.5 py-2 text-sm",
  md: "min-h-[44px] px-5 py-2.5 text-sm",
  lg: "min-h-[52px] px-6 py-3 text-base",
  icon: "h-11 w-11 p-0",
};

function Spinner() {
  return (
    <span
      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  fullWidth = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        BASE,
        VARIANTS[variant],
        SIZES[size],
        fullWidth && "w-full",
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : leftIcon}
      {children}
    </button>
  );
}
