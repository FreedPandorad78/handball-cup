import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import {
  fixtureApi,
  type CategoriaFixture,
  type ConfigFixture,
  type PlanFixture,
} from "../../api/fixtureApi";
import { useAsync } from "../../hooks/useAsync";
import { sitioApi } from "../../api/sitioApi";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Select } from "../../components/ui/Select";
import { useDialogo } from "../../components/ui/useDialogo";
import { categoriaLabel, type Categoria } from "../../lib/categories";
import { formatFechaLarga } from "../../lib/format";
import { TablerosGrupos } from "../../components/fixture/TablerosGrupos";
import { CalendarioFixture } from "../../components/fixture/CalendarioFixture";
import {
  LETRAS_GRUPO,
  diasEntre,
  gruposSolos,
  horariosDelDia,
  partidosDeGrupo,
  sortearGrupos,
} from "../../lib/fixture";

type Ajustes = Omit<ConfigFixture, "categorias">;

const AJUSTES_INICIALES: Ajustes = {
  desde: "2026-12-16",
  hasta: "2026-12-20",
  dias_sin_partidos: [],
  canchas: ["Coliseo Hermano Gumer", "Cancha Hermano Gumer"],
  hora_inicio: "08:00",
  hora_fin: "18:00",
  minutos_por_partido: 80,
  duracion_tiempo: 30,
};

// Lo que se escribió en el paso 2 se recuerda en este navegador, por si se
// recarga la página a mitad de camino.
const CLAVE_AJUSTES = "mhc_fixture_ajustes";

function leerAjustes(): Ajustes {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? "null");
    if (guardado && typeof guardado === "object") return { ...AJUSTES_INICIALES, ...guardado };
  } catch {
    /* sin almacenamiento: se usan los valores de siempre */
  }
  return AJUSTES_INICIALES;
}

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy font-display text-lg text-cream">
          {n}
        </span>
        <div className="min-w-0 flex-1 space-y-4">
          <h2 className="pt-1 font-semibold text-navy">{titulo}</h2>
          {children}
        </div>
      </div>
    </Card>
  );
}

// --- Paso 1: grupos de una categoría ----------------------------------------

function GruposCategoria({
  cat,
  onCambio,
  onAviso,
  onBorrar,
}: {
  cat: CategoriaFixture;
  onCambio: (categorias: CategoriaFixture[]) => void;
  onAviso: (a: AlertState) => void;
  onBorrar: (cat: CategoriaFixture) => void;
}) {
  const original = useMemo(
    () => Object.fromEntries(cat.equipos.map((e) => [e.id, e.grupo])) as Record<number, string>,
    [cat.equipos],
  );
  const [grupos, setGrupos] = useState(original);
  const [guardando, setGuardando] = useState(false);
  // Cuántos grupos hay (puede haber uno vacío mientras se arman a mano) y un
  // contador de sorteos para repetir la animación.
  const [nGrupos, setNGrupos] = useState(() => new Set(Object.values(original)).size);
  const [sorteo, setSorteo] = useState(0);
  useEffect(() => {
    setGrupos(original);
    setNGrupos(new Set(Object.values(original)).size);
  }, [original]);
  const sortear = (cuantosGrupos: number) => {
    setNGrupos(cuantosGrupos);
    setGrupos(sortearGrupos(cat.equipos.map((x) => x.id), cuantosGrupos));
    setSorteo((s) => s + 1);
  };

  const n = cat.equipos.length;
  const maxGrupos = Math.max(1, Math.min(LETRAS_GRUPO.length, Math.floor(n / 2)));
  const cambiado = cat.equipos.some((e) => grupos[e.id] !== original[e.id]);
  const solos = gruposSolos(grupos);
  const conFixture = cat.partidos_grupos > 0;
  // Los tableros: las letras de los grupos elegidos, más alguna que ya tenga un equipo.
  const letras = [...new Set([...LETRAS_GRUPO.slice(0, Math.max(1, nGrupos)), ...Object.values(grupos)])].sort();
  const vacios = letras.filter((g) => !Object.values(grupos).includes(g));

  const tamanos = LETRAS_GRUPO.map((g) => [g, Object.values(grupos).filter((x) => x === g).length] as const).filter(
    ([, c]) => c > 0,
  );
  const totalPartidos = tamanos.reduce((s, [, c]) => s + partidosDeGrupo(c), 0);

  const guardar = async () => {
    setGuardando(true);
    try {
      onCambio(await fixtureApi.guardarGrupos(cat.categoria, grupos));
      onAviso({ tone: "success", message: `Grupos de ${categoriaLabel(cat.categoria)} guardados.` });
    } catch (err) {
      onAviso({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="rounded-xl border border-navy/10 p-4" aria-label={categoriaLabel(cat.categoria)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-navy">{categoriaLabel(cat.categoria)}</h3>
        <span className="text-sm text-navy/60">
          {n === 1 ? "1 equipo" : `${n} equipos`}
        </span>
      </div>

      {n < 2 ? (
        <p className="mt-2 text-sm text-navy/60">
          {n === 0
            ? "Todavía no hay equipos aprobados."
            : "Con un solo equipo no hay partidos. Aprueba más inscripciones."}
        </p>
      ) : conFixture ? (
        <div className="mt-3 space-y-3">
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            ✓ Ya tiene fixture: {cat.partidos_grupos} partidos de grupos
            {cat.partidos_jugados > 0 ? `, ${cat.partidos_jugados} ya jugados o en juego` : ""}.
          </p>
          <ul className="grid gap-1 text-sm text-navy/80 sm:grid-cols-2">
            {cat.equipos.map((e) => (
              <li key={e.id}>
                <span className="font-semibold">Grupo {e.grupo}</span> · {e.nombre}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin/partidos"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-navy/20 px-3.5 text-sm font-semibold text-navy hover:bg-navy/5"
            >
              Ver en Partidos
            </Link>
            {cat.partidos_jugados === 0 && (
              <Button variant="outline" size="sm" onClick={() => onBorrar(cat)}>
                Borrar este fixture para rehacerlo
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Select
                label="¿Cuántos grupos?"
                options={Array.from({ length: maxGrupos }, (_, i) => ({
                  value: String(i + 1),
                  label: i === 0 ? "1 grupo" : `${i + 1} grupos`,
                }))}
                value={String(Math.min(Math.max(1, nGrupos), maxGrupos))}
                onChange={(e) => sortear(Number(e.target.value))}
              />
            </div>
            {nGrupos > 1 && (
              <Button variant="outline" onClick={() => sortear(nGrupos)}>
                Sortear
              </Button>
            )}
          </div>

          <TablerosGrupos
            equipos={cat.equipos}
            grupos={grupos}
            letras={letras}
            sorteo={sorteo}
            onCambio={setGrupos}
          />

          <p className="text-sm text-navy/70">
            {tamanos.map(([g, c]) => `Grupo ${g}: ${c} equipos`).join(" · ")} → {totalPartidos} partidos
          </p>
          {vacios.length > 0 && (
            <p className="text-sm text-amber-800" role="status">
              {vacios.length === 1 ? `El grupo ${vacios[0]} está vacío` : `Los grupos ${vacios.join(", ")} están vacíos`}:
              mueve equipos ahí o elige menos grupos.
            </p>
          )}
          {solos.length > 0 && (
            <p className="text-sm text-red-700" role="alert">
              {solos.length === 1 ? `El grupo ${solos[0]} tiene` : `Los grupos ${solos.join(", ")} tienen`} un
              solo equipo: así no puede jugar contra nadie.
            </p>
          )}
          {cambiado && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={guardar} loading={guardando} disabled={solos.length > 0 || vacios.length > 0}>
                Guardar grupos
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setGrupos(original);
                  setNGrupos(new Set(Object.values(original)).size);
                }}
              >
                Deshacer
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// --- Paso 2: días, horas y canchas -------------------------------------------

function AjustesCalendario({
  ajustes,
  errores,
  onCambio,
}: {
  ajustes: Ajustes;
  errores: Record<string, string>;
  onCambio: (a: Ajustes) => void;
}) {
  const dias = diasEntre(ajustes.desde, ajustes.hasta);
  const sin = new Set(ajustes.dias_sin_partidos);
  const set = <K extends keyof Ajustes>(k: K, v: Ajustes[K]) => onCambio({ ...ajustes, [k]: v });

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          type="date"
          label="Primer día de partidos"
          value={ajustes.desde}
          error={errores.desde}
          onChange={(e) => set("desde", e.target.value)}
        />
        <Input
          type="date"
          label="Último día para la fase de grupos"
          value={ajustes.hasta}
          error={errores.hasta}
          onChange={(e) => set("hasta", e.target.value)}
        />
      </div>

      {dias.length > 0 && (
        <div>
          <p className="text-sm font-medium text-navy">Días con partidos</p>
          <p className="text-xs text-navy/60">Toca un día para dejarlo libre (por ejemplo, el de descanso).</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {dias.map((d) => {
              const libre = sin.has(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={!libre}
                  onClick={() =>
                    set(
                      "dias_sin_partidos",
                      libre ? ajustes.dias_sin_partidos.filter((x) => x !== d) : [...ajustes.dias_sin_partidos, d],
                    )
                  }
                  className={`min-h-[40px] rounded-xl border px-3 text-sm font-semibold ${
                    libre
                      ? "border-dashed border-navy/30 text-navy/40 line-through"
                      : "border-navy bg-navy text-cream"
                  }`}
                >
                  {formatFechaLarga(d)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <p className="text-sm font-medium text-navy">Canchas</p>
        <div className="mt-2 space-y-2">
          {ajustes.canchas.map((c, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label={`Cancha ${i + 1}`}
                  value={c}
                  maxLength={100}
                  onChange={(e) => set("canchas", ajustes.canchas.map((x, j) => (j === i ? e.target.value : x)))}
                />
              </div>
              {ajustes.canchas.length > 1 && (
                <Button
                  variant="ghost"
                  aria-label={`Quitar cancha ${i + 1}`}
                  onClick={() => set("canchas", ajustes.canchas.filter((_, j) => j !== i))}
                >
                  Quitar
                </Button>
              )}
            </div>
          ))}
          {errores.canchas && <p className="text-xs text-red-600">{errores.canchas}</p>}
          {ajustes.canchas.length < 10 && (
            <Button variant="outline" size="sm" onClick={() => set("canchas", [...ajustes.canchas, ""])}>
              + Agregar cancha
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          type="time"
          label="Hora del primer partido"
          value={ajustes.hora_inicio}
          error={errores.hora_inicio}
          onChange={(e) => set("hora_inicio", e.target.value)}
        />
        <Input
          type="time"
          label="Hora del último partido (a más tardar)"
          value={ajustes.hora_fin}
          error={errores.hora_fin}
          onChange={(e) => set("hora_fin", e.target.value)}
        />
        <Input
          type="number"
          inputMode="numeric"
          min={5}
          max={45}
          label="Minutos de cada tiempo"
          value={String(ajustes.duracion_tiempo)}
          error={errores.duracion_tiempo}
          onChange={(e) => set("duracion_tiempo", Number(e.target.value))}
        />
        <Input
          type="number"
          inputMode="numeric"
          min={20}
          max={240}
          label="Cada cuántos minutos empieza un partido"
          value={String(ajustes.minutos_por_partido)}
          error={errores.minutos_por_partido}
          onChange={(e) => set("minutos_por_partido", Number(e.target.value))}
        />
      </div>
      <p className="text-xs text-navy/60">
        Ejemplo: con tiempos de 30 minutos, 80 minutos entre partidos deja 10 de descanso y 10 para cambiar de
        equipos. Cada equipo juega como máximo un partido por día.
      </p>
    </div>
  );
}

// --- Paso 3: vista previa ---------------------------------------------------

function VistaPrevia({ plan }: { plan: PlanFixture }) {
  const porDia = useMemo(() => {
    const m = new Map<string, PlanFixture["partidos"]>();
    for (const p of plan.partidos) m.set(p.fecha, [...(m.get(p.fecha) ?? []), p]);
    return [...m.entries()];
  }, [plan.partidos]);

  return (
    <div className="space-y-4">
      {plan.errores.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {plan.errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {plan.avisos.map((a) => (
        <p
          key={a}
          className={`rounded-xl p-3 text-sm ${plan.sin_lugar.length ? "bg-red-50 text-red-700" : "bg-gold/15 text-navy"}`}
        >
          {a}
        </p>
      ))}
      {plan.resumen.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {plan.resumen.map((r) => (
            <li key={`${r.categoria}-${r.grupo}`} className="rounded-full bg-navy/5 px-3 py-1 text-navy">
              {categoriaLabel(r.categoria)} · Grupo {r.grupo}: {r.partidos} partidos en {r.jornadas} fechas
            </li>
          ))}
        </ul>
      )}

      {porDia.map(([dia, partidos]) => (
        <div key={dia}>
          <h3 className="font-semibold text-navy">
            {formatFechaLarga(dia)} <span className="font-normal text-navy/60">· {partidos.length} partidos</span>
          </h3>
          <ul className="mt-2 divide-y divide-navy/10 overflow-hidden rounded-xl border border-navy/10">
            {partidos.map((p) => (
              <li key={`${p.local.id}-${p.visitante.id}`} className="px-3 py-2 text-sm">
                <p className="font-semibold text-navy">
                  {p.local.nombre} <span className="text-navy/50">vs</span> {p.visitante.nombre}
                </p>
                <p className="text-xs text-navy/60">
                  {p.hora} · {p.cancha} · {categoriaLabel(p.categoria)} · Grupo {p.grupo} · Fecha {p.jornada}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {plan.sin_lugar.length > 0 && (
        <div>
          <h3 className="font-semibold text-red-700">Sin lugar en el calendario</h3>
          <ul className="mt-1 text-sm text-navy/80">
            {plan.sin_lugar.map((p) => (
              <li key={`${p.local.id}-${p.visitante.id}`}>
                {p.local.nombre} vs {p.visitante.nombre} · {categoriaLabel(p.categoria)} · Grupo {p.grupo}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// --- Página -----------------------------------------------------------------

/**
 * Generador del fixture de la fase de grupos: grupos → días y canchas → vista
 * previa → crear. La fase final se arma a mano en Partidos cuando se conozcan
 * los clasificados.
 */
export function FixtureAdminPage() {
  const { data, loading, error, reload } = useAsync(() => fixtureApi.estado(), []);
  const [categorias, setCategorias] = useState<CategoriaFixture[] | null>(null);
  const [ajustes, setAjustesState] = useState<Ajustes>(leerAjustes);
  const [elegidas, setElegidas] = useState<Set<Categoria> | null>(null);
  const [plan, setPlan] = useState<PlanFixture | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [calculando, setCalculando] = useState(false);
  const [creando, setCreando] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);
  // Cambia al crear o borrar partidos: el calendario del paso 4 se vuelve a cargar.
  const [versionCalendario, setVersionCalendario] = useState(0);
  const { confirmar, dialogo } = useDialogo();

  useEffect(() => {
    if (data) setCategorias(data);
  }, [data]);

  const disponibles = (categorias ?? []).filter((c) => c.equipos.length >= 2 && c.partidos_grupos === 0);
  const seleccion = elegidas ?? new Set(disponibles.map((c) => c.categoria));
  const config: ConfigFixture = {
    ...ajustes,
    categorias: disponibles.map((c) => c.categoria).filter((c) => seleccion.has(c)),
  };

  // Los ajustes se guardan en el servidor para que cualquier organizador los
  // vea (antes solo quedaban en este navegador). Se guardan un momento después
  // de dejar de escribir; localStorage queda de respaldo si no hay conexión.
  const guardarEnServidor = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ajustesEstado, setAjustesEstado] = useState<"" | "guardando" | "guardado" | "error">("");
  useEffect(() => {
    let vivo = true;
    sitioApi
      .ajustesFixture()
      .then((a) => {
        if (vivo && a) setAjustesState((actual) => ({ ...actual, ...a }));
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (guardarEnServidor.current) clearTimeout(guardarEnServidor.current);
    };
  }, []);

  const setAjustes = (a: Ajustes) => {
    setAjustesState(a);
    setPlan(null);
    setErrores({});
    try {
      localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(a));
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
    if (guardarEnServidor.current) clearTimeout(guardarEnServidor.current);
    guardarEnServidor.current = setTimeout(() => {
      setAjustesEstado("guardando");
      sitioApi
        .guardarAjustesFixture(a)
        .then(() => setAjustesEstado("guardado"))
        // A medio escribir (una fecha incompleta) el servidor los rechaza: se
        // reintenta con el próximo cambio y el error de verdad sale al previsualizar.
        .catch(() => setAjustesEstado("error"));
    }, 900);
  };

  const alCambiarGrupos = (nuevas: CategoriaFixture[]) => {
    setCategorias(nuevas);
    setPlan(null);
  };

  const verPrevia = async () => {
    setAlert(null);
    setErrores({});
    setCalculando(true);
    try {
      setPlan(await fixtureApi.previsualizar(config));
    } catch (err) {
      setPlan(null);
      const detalles = getErrorDetails(err);
      setErrores(detalles);
      setAlert({
        tone: "error",
        message: Object.keys(detalles).length ? "Revisa los datos marcados en el paso 2." : getErrorMessage(err),
      });
    } finally {
      setCalculando(false);
    }
  };

  const crear = async () => {
    if (!plan) return;
    const ok = await confirmar({
      titulo: `¿Crear los ${plan.partidos.length} partidos?`,
      mensaje:
        "Quedan programados y se ven en el sitio público. Después puedes moverlos a tu gusto en el paso 4.",
      confirmar: "Sí, crear el fixture",
    });
    if (!ok) return;
    setCreando(true);
    try {
      const { creados } = await fixtureApi.generar(config);
      setAlert({ tone: "success", message: `Listo: se crearon ${creados} partidos. Acomódalos a tu gusto en el paso 4.` });
      setPlan(null);
      setElegidas(null);
      setCategorias(await fixtureApi.estado());
      setVersionCalendario((v) => v + 1);
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setCreando(false);
    }
  };

  const borrar = async (cat: CategoriaFixture) => {
    const ok = await confirmar({
      titulo: `¿Borrar el fixture de ${categoriaLabel(cat.categoria)}?`,
      mensaje: `Se eliminan sus ${cat.partidos_grupos} partidos de grupos (ninguno se ha jugado). Los equipos no se tocan.`,
      confirmar: "Sí, borrar",
      tono: "danger",
    });
    if (!ok) return;
    try {
      const { borrados } = await fixtureApi.borrar(cat.categoria);
      setAlert({ tone: "success", message: `Se borraron ${borrados} partidos.` });
      setPlan(null);
      setCategorias(await fixtureApi.estado());
      setVersionCalendario((v) => v + 1);
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  if (loading && !categorias) return <LoadingState label="Cargando equipos…" />;
  if (error || !categorias) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const sinEquipos = categorias.every((c) => c.equipos.length < 2);

  return (
    <div className="space-y-4">
      {dialogo}
      <SectionTitle>Fixture</SectionTitle>
      <p className="text-sm text-navy/70">
        Arma los partidos de la <strong>fase de grupos</strong> con los equipos aprobados: todos contra todos
        dentro de cada grupo. La fase final (semifinales y final) se crea a mano en{" "}
        <Link to="/admin/partidos" className="font-semibold underline">
          Partidos
        </Link>{" "}
        cuando se sepa quién clasificó.
      </p>
      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      <Paso n={1} titulo="Grupos de cada categoría">
        {sinEquipos && (
          <p className="rounded-xl bg-navy/5 p-3 text-sm text-navy/70">
            Todavía no hay equipos aprobados. Aprueba las inscripciones en{" "}
            <Link to="/admin/inscripciones" className="font-semibold underline">
              Inscripciones
            </Link>{" "}
            y vuelve aquí.
          </p>
        )}
        <div className="space-y-3">
          {categorias.map((c) => (
            <GruposCategoria key={c.categoria} cat={c} onCambio={alCambiarGrupos} onAviso={setAlert} onBorrar={borrar} />
          ))}
        </div>
      </Paso>

      <Paso n={2} titulo="Días, horas y canchas">
        <AjustesCalendario ajustes={ajustes} errores={errores} onCambio={setAjustes} />
        <p className="mt-2 text-xs text-navy/50" aria-live="polite">
          {ajustesEstado === "guardando"
            ? "Guardando…"
            : ajustesEstado === "guardado"
              ? "Guardado: los demás organizadores ven estos mismos ajustes."
              : "Estos ajustes se comparten con los demás organizadores."}
        </p>
      </Paso>

      <Paso n={3} titulo="Revisa y crea los partidos">
        {disponibles.length === 0 ? (
          <p className="text-sm text-navy/70">
            {sinEquipos
              ? "Cuando haya equipos aprobados podrás armar el fixture aquí."
              : "Todas las categorías con equipos ya tienen fixture."}
          </p>
        ) : (
          <>
            <fieldset>
              <legend className="text-sm font-medium text-navy">Categorías que entran</legend>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                {disponibles.map((c) => (
                  <label key={c.categoria} className="flex min-h-[40px] items-center gap-2 text-sm text-navy">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-navy"
                      checked={seleccion.has(c.categoria)}
                      onChange={(e) => {
                        const s = new Set(seleccion);
                        if (e.target.checked) s.add(c.categoria);
                        else s.delete(c.categoria);
                        setElegidas(s);
                        setPlan(null);
                      }}
                    />
                    {categoriaLabel(c.categoria)}
                  </label>
                ))}
              </div>
            </fieldset>
            <Button onClick={verPrevia} loading={calculando} disabled={config.categorias.length === 0}>
              Ver cómo queda
            </Button>
            <p className="text-xs text-navy/60">Esto todavía no guarda nada.</p>

            {plan && (
              <>
                <VistaPrevia plan={plan} />
                {plan.partidos.length > 0 && plan.errores.length === 0 && plan.sin_lugar.length === 0 && (
                  <Button variant="success" size="lg" fullWidth loading={creando} onClick={crear}>
                    Crear los {plan.partidos.length} partidos
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </Paso>

      {categorias.some((c) => c.partidos_grupos > 0) && (
        <Paso n={4} titulo="Acomoda el calendario">
          <CalendarioFixture
            key={versionCalendario}
            canchasConfig={ajustes.canchas}
            horasConfig={horariosDelDia(ajustes.hora_inicio, ajustes.hora_fin, ajustes.minutos_por_partido)}
          />
        </Paso>
      )}
    </div>
  );
}
