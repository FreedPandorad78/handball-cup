import { useState } from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../../api/client";
import { partidosApi } from "../../api/partidosApi";
import { reportesApi } from "../../api/reportesApi";
import { useAsync } from "../../hooks/useAsync";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { Select } from "../../components/ui/Select";
import { categoriaLabel, categoriaOptions, type Categoria } from "../../lib/categories";
import { faseLabel } from "../../lib/fases";
import { formatFecha, formatFechaLarga } from "../../lib/format";

const HOJAS = [
  ["Posiciones", "la tabla de cada categoría y grupo"],
  ["Goleadores", "todos, de mayor a menor"],
  ["Resultados", "cada partido con su marcador"],
  ["Jugadores", "goles y sanciones de cada uno"],
  ["Jugadas", "cada gol y sanción, minuto a minuto"],
] as const;

function DescargarExcel() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [bajando, setBajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  const descargar = async () => {
    setError(null);
    setListo(false);
    setBajando(true);
    try {
      await reportesApi.descargarTorneo(categoria);
      setListo(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBajando(false);
    }
  };

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="heading text-2xl text-navy">Excel del torneo</h2>
        <p className="mt-1 text-sm text-navy/70">Un solo archivo con estas hojas:</p>
        <ul className="mt-2 grid gap-1 text-sm text-navy/80 sm:grid-cols-2">
          {HOJAS.map(([hoja, que]) => (
            <li key={hoja}>
              <strong>{hoja}:</strong> {que}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-navy/60">
          Solo cuentan los partidos terminados. Cada hoja trae filtros en el encabezado para ordenar y
          buscar.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="sm:w-72">
          <Select
            label="Categoría"
            options={[{ value: "", label: "Todas las categorías" }, ...categoriaOptions()]}
            value={categoria}
            onChange={(e) => setCategoria(e.target.value as Categoria | "")}
          />
        </div>
        <Button loading={bajando} onClick={descargar}>
          ⬇ Descargar Excel
        </Button>
      </div>
      {listo && (
        <p className="text-sm text-emerald-700" role="status">
          ✓ Listo. Búscalo en las descargas de tu equipo.
        </p>
      )}
      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}

function Actas({ base }: { base: string }) {
  const { data: partidos, loading, error, reload } = useAsync(
    () => partidosApi.list({ estado: "FINALIZADO" }),
    [],
  );
  const [fecha, setFecha] = useState("");
  const [categoria, setCategoria] = useState<Categoria | "">("");

  if (loading) return <LoadingState label="Cargando partidos…" />;
  if (error || !partidos) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const fechas = [...new Set(partidos.map((p) => p.fecha))].sort().reverse();
  const visibles = partidos
    .filter((p) => (!fecha || p.fecha === fecha) && (!categoria || p.categoria === categoria))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.hora.localeCompare(b.hora));
  const enlaceDia = `${base}/actas?${new URLSearchParams({
    fecha,
    ...(categoria ? { categoria } : {}),
  }).toString()}`;

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="heading text-2xl text-navy">Actas de los partidos</h2>
        <p className="mt-1 text-sm text-navy/70">
          Abre un acta y toca <strong>«Imprimir / Guardar PDF»</strong>. Para tenerla en PDF, elige
          «Guardar como PDF» en la ventana de impresión (también funciona en el celular).
        </p>
      </div>

      {partidos.length === 0 ? (
        <p className="rounded-xl bg-navy/5 p-4 text-sm text-navy/70">
          Todavía no hay partidos terminados. Las actas aparecen aquí cuando la mesa cierra cada partido.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Día"
              options={[
                { value: "", label: "Todos los días" },
                ...fechas.map((f) => ({ value: f, label: formatFechaLarga(f) })),
              ]}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
            <Select
              label="Categoría"
              options={[{ value: "", label: "Todas las categorías" }, ...categoriaOptions()]}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as Categoria | "")}
            />
          </div>

          {fecha && visibles.length > 0 && (
            <Link
              to={enlaceDia}
              className="flex min-h-[48px] items-center justify-center rounded-xl bg-navy px-4 text-center font-semibold text-cream hover:bg-navy/90"
            >
              🖨 {visibles.length === 1 ? "Imprimir el acta de este día" : `Imprimir las ${visibles.length} actas de este día`}
            </Link>
          )}

          {visibles.length === 0 ? (
            <p className="text-sm text-navy/60">No hay partidos terminados con esos filtros.</p>
          ) : (
            <ul className="divide-y divide-navy/10 overflow-hidden rounded-xl border border-navy/10">
              {visibles.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy">
                      {p.equipo_local?.nombre ?? "—"}{" "}
                      <span className="whitespace-nowrap text-gold-dark">
                        {p.goles_local ?? "—"} – {p.goles_visitante ?? "—"}
                      </span>{" "}
                      {p.equipo_visitante?.nombre ?? "—"}
                    </p>
                    <p className="text-xs text-navy/60">
                      {formatFecha(p.fecha)} · {p.hora} · {categoriaLabel(p.categoria)}
                      {p.fase ? ` · ${faseLabel(p.fase)}` : ""} · N.º {p.id}
                    </p>
                  </div>
                  <Link
                    to={`${base}/partidos/${p.id}/acta`}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-navy/20 px-3.5 text-sm font-semibold text-navy hover:bg-navy/5"
                  >
                    Ver acta
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

/**
 * Reportes del torneo: el Excel y las actas en PDF. La usan Estadísticas (en
 * /reportes) y la gestión (dentro de su panel); `base` dice dónde están las
 * actas de cada uno.
 */
export function ReportesPage({ base = "/reportes" }: { base?: string }) {
  return (
    <div className="space-y-6">
      <DescargarExcel />
      <Actas base={base} />
    </div>
  );
}
