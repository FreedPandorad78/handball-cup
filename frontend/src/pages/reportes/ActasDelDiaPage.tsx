import { useNavigate, useSearchParams } from "react-router-dom";
import { partidosApi } from "../../api/partidosApi";
import { useAsync } from "../../hooks/useAsync";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { ActaDocumento, cargarActa } from "../admin/ActaImprimiblePage";
import { categoriaLabel, CATEGORIAS, type Categoria } from "../../lib/categories";
import { formatFechaLarga } from "../../lib/format";

/**
 * Todas las actas de un día, una por hoja, para imprimirlas o guardarlas en un
 * solo PDF. `?fecha=AAAA-MM-DD` y, si se quiere, `&categoria=…`.
 */
export function ActasDelDiaPage({ volverA = "/reportes" }: { volverA?: string }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fecha = params.get("fecha") ?? "";
  const pedida = params.get("categoria");
  const categoria = CATEGORIAS.includes(pedida as Categoria) ? (pedida as Categoria) : undefined;

  const { data, loading, error, reload } = useAsync(async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return [];
    const partidos = await partidosApi.list({ estado: "FINALIZADO", fecha, categoria });
    partidos.sort((a, b) => a.hora.localeCompare(b.hora) || a.id - b.id);
    return Promise.all(partidos.map((p) => cargarActa(p.id)));
  }, [fecha, categoria]);

  if (loading) return <LoadingState label="Preparando las actas…" />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} volverA={volverA} />;

  const titulo = `Actas del ${fecha ? formatFechaLarga(fecha) : "día"}${categoria ? ` · ${categoriaLabel(categoria)}` : ""}`;

  return (
    <div className="mx-auto max-w-4xl bg-white px-6 py-8 text-navy print:px-0 print:py-0">
      <div className="mb-6 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => navigate(volverA)}>
            ← Volver a reportes
          </Button>
          {data.length > 0 && (
            <Button variant="primary" onClick={() => window.print()}>
              Imprimir / Guardar PDF ({data.length})
            </Button>
          )}
        </div>
        <h1 className="heading text-2xl">{titulo}</h1>
        {data.length > 0 ? (
          <p className="text-sm text-navy/70">
            Cada acta sale en una hoja aparte. Para un solo PDF con todas, elige «Guardar como PDF» en la
            ventana de impresión.
          </p>
        ) : (
          <p className="rounded-xl bg-navy/5 p-4 text-sm text-navy/70">
            Ese día no hay partidos terminados.
          </p>
        )}
      </div>
      {data.map((datos, i) => (
        <div key={datos.acta.partido.id} className={i > 0 ? "acta-siguiente mt-12 border-t-4 border-dashed border-navy/20 pt-8 print:mt-0 print:border-0 print:pt-0" : ""}>
          <ActaDocumento datos={datos} />
        </div>
      ))}
    </div>
  );
}
