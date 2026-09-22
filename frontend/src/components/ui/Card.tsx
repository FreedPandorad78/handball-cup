import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ children, className = "", ...rest }: CardProps) {
  return (
    // cn() y no concatenación: sin tailwind-merge, un `bg-*` pasado por
    // className no se aplicaba —ganaba el `bg-white` de acá por el orden en el
    // CSS compilado, no por el orden de las clases— y el override fallaba en
    // silencio. Es el mismo motivo por el que Button usa cn().
    <div className={cn("rounded-xl bg-white shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}
