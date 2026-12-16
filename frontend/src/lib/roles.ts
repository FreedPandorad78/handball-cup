import type { Rol } from "../api/authApi";

/**
 * Fuente única de los roles en el frontend. Espeja `backend/app/utils/auth.py`:
 *  - ADMIN y ORGANIZADOR gestionan el torneo (ROLES_GESTION). El organizador
 *    no maneja cuentas ni reabre actas: eso es solo del ADMIN.
 *  - PLANILLERO opera la planilla de los partidos de su mesa.
 *  - DELEGADO (entrenador) inscribe sus equipos desde /entrenador.
 *  - ESTADISTICAS verifica las actas contra la planilla física
 *    (/reportes/verificacion), reabre y corrige las que no coinciden, y baja
 *    los reportes. Sin acceso a la inscripción privada.
 */

export const ROL_LABEL: Record<Rol, string> = {
  ADMIN: "Administrador",
  ORGANIZADOR: "Organizador",
  PLANILLERO: "Planillero",
  DELEGADO: "Entrenador",
  ESTADISTICAS: "Estadísticas",
};

/** Roles de las cuentas que el ADMIN crea desde el panel (tabla `usuarios`). */
export type RolCuenta = Extract<Rol, "ORGANIZADOR" | "DELEGADO" | "ESTADISTICAS">;

export const ROLES_CUENTA: RolCuenta[] = ["ORGANIZADOR", "DELEGADO", "ESTADISTICAS"];

export const ROL_CUENTA_AYUDA: Record<RolCuenta, string> = {
  ORGANIZADOR:
    "Gestiona el torneo: equipos, partidos, planilla, agenda y contenido. No maneja cuentas ni reabre actas.",
  DELEGADO: "Entrenador de uno o varios equipos. Inscribe a sus jugadores y asistentes.",
  ESTADISTICAS:
    "Verifica las actas contra la planilla física y corrige las que no coinciden (reabriéndolas). Descarga el Excel y las actas en PDF.",
};

export function puedeGestionar(rol: Rol | null): boolean {
  return rol === "ADMIN" || rol === "ORGANIZADOR";
}

/** Reportes (Excel del torneo, actas en PDF): la gestión y Estadísticas. */
export function puedeVerReportes(rol: Rol | null): boolean {
  return puedeGestionar(rol) || rol === "ESTADISTICAS";
}

export function puedePlanillar(rol: Rol | null): boolean {
  return puedeGestionar(rol) || rol === "PLANILLERO";
}

/** Pantalla a la que va cada rol al entrar o al tocar «Ir al panel». */
export function panelInicial(rol: Rol | null): string {
  if (puedeGestionar(rol)) return "/admin/dashboard";
  if (rol === "PLANILLERO") return "/staff/planilla";
  if (rol === "DELEGADO") return "/entrenador";
  if (rol === "ESTADISTICAS") return "/reportes/verificacion";
  return "/cuenta";
}

/**
 * Adónde ir al iniciar sesión. Solo la gestión vuelve a la página que pidió
 * antes del login (`desde`); el resto va siempre a su panel, para que un
 * enlace de admin no deje a un planillero en un 403 apenas entra.
 */
export function destinoTrasLogin(rol: Rol | null, desde?: string): string {
  if (puedeGestionar(rol) && desde) return desde;
  return panelInicial(rol);
}
