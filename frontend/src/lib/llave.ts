import type { Categoria, Partido } from "../api/types";

/**
 * Llave de la fase final de una categoría, para el dibujo del fixture.
 *
 * Sale de la programación oficial de finales (PROGRAMCIÓN FINALES MHC 2026):
 * cada categoría es un solo grupo; las semifinales son 1.º vs 4.º y 2.º vs 3.º
 * (viernes 18, Coliseo Principal) y el sábado 19 se juegan tercer puesto y
 * final. Infantil Femenino no tiene semifinales: final 1.º vs 2.º, tercer
 * puesto 3.º vs 4.º. Quinto puesto solo en Infantil Femenino y Cadete
 * Masculino. Mientras un partido no esté creado, la casilla muestra de dónde
 * sale cada equipo («1.º del grupo», «Ganador semifinal 1»…).
 */
interface Programacion {
  semis?: [string, string]; // horas del viernes 18: 1.º vs 4.º, 2.º vs 3.º
  tercer: string; // sábado 19
  final: string; // sábado 19
  quinto?: string; // sábado 19, Coliseo Alterno
}

const PROGRAMACION: Record<Categoria, Programacion> = {
  INFANTIL_MASCULINO: { semis: ["14:00", "15:00"], tercer: "10:00", final: "14:00" },
  CADETE_FEMENINO: { semis: ["16:00", "17:00"], tercer: "11:00", final: "15:00" },
  CADETE_MASCULINO: { semis: ["18:00", "19:00"], tercer: "12:00", final: "16:00", quinto: "10:00" },
  INFANTIL_FEMENINO: { tercer: "09:00", final: "13:00", quinto: "09:00" },
};

export interface Lado {
  /** Nombre del equipo, o de dónde sale mientras no se sepa. */
  nombre: string;
  /** True si todavía es un rótulo («1.º del grupo»), no un equipo. */
  pendiente: boolean;
  color?: string | null;
  goles?: number | null;
  ganador?: boolean;
}

export interface Casilla {
  clave: "sf1" | "sf2" | "final" | "tercer" | "quinto";
  titulo: string;
  cuando: string; // «Vie 18 · 14:00»
  partido?: Partido;
  local: Lado;
  visitante: Lado;
}

export interface Llave {
  semis: [Casilla, Casilla] | null;
  final: Casilla;
  tercer: Casilla;
  quinto: Casilla | null;
  campeon: string | null;
}

const fase = (p: Partido) => (p.fase ?? "").trim().toUpperCase();

/** Ganador y perdedor de un partido terminado (con la serie de 7 m si hubo empate). */
export function resultado(p: Partido | undefined): { ganador: "local" | "visitante" } | null {
  if (!p || p.estado !== "FINALIZADO" || p.goles_local == null || p.goles_visitante == null) return null;
  if (p.goles_local !== p.goles_visitante) {
    return { ganador: p.goles_local > p.goles_visitante ? "local" : "visitante" };
  }
  const l = p.goles_7m_local;
  const v = p.goles_7m_visitante;
  if (l == null || v == null || l === v) return null;
  return { ganador: l > v ? "local" : "visitante" };
}

const nombreDe = (p: Partido, lado: "local" | "visitante") =>
  (lado === "local" ? p.equipo_local?.nombre : p.equipo_visitante?.nombre) ?? "Por definir";

const rotulo = (nombre: string): Lado => ({ nombre, pendiente: true });

/** Equipo que sale de una semifinal (ganador o perdedor), o el rótulo si aún no se sabe. */
function deSemi(semi: Partido | undefined, n: 1 | 2, quien: "ganador" | "perdedor"): Lado {
  const r = resultado(semi);
  if (!semi || !r) return rotulo(`${quien === "ganador" ? "Ganador" : "Eliminado"} semifinal ${n}`);
  const lado = quien === "ganador" ? r.ganador : r.ganador === "local" ? "visitante" : "local";
  const equipo = lado === "local" ? semi.equipo_local : semi.equipo_visitante;
  return { nombre: equipo?.nombre ?? "Por definir", pendiente: false, color: equipo?.color };
}

function casilla(
  clave: Casilla["clave"],
  titulo: string,
  cuando: string,
  partido: Partido | undefined,
  local: Lado,
  visitante: Lado,
): Casilla {
  if (!partido) return { clave, titulo, cuando, local, visitante };
  // Creado el partido, manda su día y hora reales (pudieron moverlo).
  const dia = new Date(`${partido.fecha}T12:00:00`);
  cuando = `${["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][dia.getDay()]} ${dia.getDate()} · ${partido.hora}`;
  const r = resultado(partido);
  const visible = partido.marcador_visible && partido.goles_local != null;
  const lado = (l: "local" | "visitante"): Lado => ({
    nombre: nombreDe(partido, l),
    pendiente: false,
    color: (l === "local" ? partido.equipo_local : partido.equipo_visitante)?.color,
    goles: visible ? (l === "local" ? partido.goles_local : partido.goles_visitante) : null,
    ganador: r?.ganador === l,
  });
  return { clave, titulo, cuando, partido, local: lado("local"), visitante: lado("visitante") };
}

export function armarLlave(categoria: Categoria, partidos: Partido[]): Llave {
  const prog = PROGRAMACION[categoria];
  const de = (f: string) =>
    partidos.filter((p) => p.categoria === categoria && fase(p) === f).sort((a, b) =>
      (a.fecha + a.hora).localeCompare(b.fecha + b.hora),
    );
  const [sf1, sf2] = de("SEMIFINAL");
  const final = de("FINAL")[0];
  const tercer = de("TERCER_PUESTO")[0];
  const quinto = de("QUINTO_PUESTO")[0];

  let semis: Llave["semis"] = null;
  let finalCasilla: Casilla;
  let tercerCasilla: Casilla;
  if (prog.semis) {
    semis = [
      casilla("sf1", "Semifinal 1", `Vie 18 · ${prog.semis[0]}`, sf1, rotulo("1.º del grupo"), rotulo("4.º del grupo")),
      casilla("sf2", "Semifinal 2", `Vie 18 · ${prog.semis[1]}`, sf2, rotulo("2.º del grupo"), rotulo("3.º del grupo")),
    ];
    finalCasilla = casilla("final", "Final", `Sáb 19 · ${prog.final}`, final, deSemi(sf1, 1, "ganador"), deSemi(sf2, 2, "ganador"));
    tercerCasilla = casilla("tercer", "Tercer puesto", `Sáb 19 · ${prog.tercer}`, tercer, deSemi(sf1, 1, "perdedor"), deSemi(sf2, 2, "perdedor"));
  } else {
    finalCasilla = casilla("final", "Final", `Sáb 19 · ${prog.final}`, final, rotulo("1.º del grupo"), rotulo("2.º del grupo"));
    tercerCasilla = casilla("tercer", "Tercer puesto", `Sáb 19 · ${prog.tercer}`, tercer, rotulo("3.º del grupo"), rotulo("4.º del grupo"));
  }
  const quintoCasilla = prog.quinto
    ? casilla("quinto", "Quinto puesto", `Sáb 19 · ${prog.quinto}`, quinto, rotulo("5.º del grupo"), rotulo("6.º del grupo"))
    : null;

  const rf = resultado(final);
  const campeon = final && rf ? nombreDe(final, rf.ganador) : null;
  return { semis, final: finalCasilla, tercer: tercerCasilla, quinto: quintoCasilla, campeon };
}
