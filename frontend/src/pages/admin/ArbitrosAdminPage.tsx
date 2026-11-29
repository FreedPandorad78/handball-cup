import { useState, type FormEvent } from "react";
import { arbitrosApi } from "../../api/arbitrosApi";
import { getErrorMessage } from "../../api/client";
import type { Arbitro } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { useDialogo } from "../../components/ui/useDialogo";

/**
 * Árbitros del torneo. Antes la lista estaba fija en el código; ahora la
 * gestión los agrega, corrige y desactiva. Para cerrar un acta se eligen 2.
 * Uno que ya pitó no se borra (se perdería de las actas): se desactiva.
 */
export function ArbitrosAdminPage() {
  const { data, loading, error, reload } = useAsync(() => arbitrosApi.list(), []);
  const { confirmar, pedirTexto, dialogo } = useDialogo();
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [alerta, setAlerta] = useState<AlertState | null>(null);

  const hacer = async (accion: () => Promise<unknown>, ok: string) => {
    setAlerta(null);
    try {
      await accion();
      setAlerta({ tone: "success", message: ok });
      await reload();
    } catch (err) {
      setAlerta({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setCreando(true);
    await hacer(() => arbitrosApi.crear(nombre.trim()), `${nombre.trim()} agregado.`);
    setNombre("");
    setCreando(false);
  };

  const renombrar = async (a: Arbitro) => {
    const nuevo = await pedirTexto({
      titulo: "Corregir el nombre",
      label: "Nombre del árbitro",
      placeholder: a.nombre,
      confirmar: "Guardar",
      requerido: true,
    });
    if (nuevo && nuevo !== a.nombre) await hacer(() => arbitrosApi.actualizar(a.id, { nombre: nuevo }), "Nombre corregido.");
  };

  const borrar = async (a: Arbitro) => {
    const ok = await confirmar({
      titulo: `¿Borrar a ${a.nombre}?`,
      mensaje: "No ha pitado ningún partido, así que no se pierde nada.",
      confirmar: "Borrar",
      tono: "danger",
    });
    if (ok) await hacer(() => arbitrosApi.borrar(a.id), `${a.nombre} borrado.`);
  };

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? undefined} onRetry={reload} />;

  const activos = data.filter((a) => a.activo !== false).length;

  return (
    <div className="space-y-5">
      {dialogo}
      <div>
        <h1 className="heading text-4xl text-navy">Árbitros</h1>
        <p className="mt-1 text-sm text-navy/70">
          Para cerrar un acta, la mesa elige 2 árbitros de esta lista.{" "}
          {activos < 2 && <strong className="text-red-700">Hacen falta al menos 2 activos.</strong>}
        </p>
      </div>
      <Alert alert={alerta} onDismiss={() => setAlerta(null)} />

      <Card className="p-4">
        <form onSubmit={crear} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input label="Agregar árbitro" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" maxLength={150} />
          </div>
          <Button type="submit" loading={creando} disabled={!nombre.trim()}>
            Agregar
          </Button>
        </form>
      </Card>

      {data.length === 0 ? (
        <Card className="p-5 text-sm text-navy/70">Todavía no hay árbitros. Agrega el primero arriba.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-navy/5">
            {data.map((a) => {
              const activo = a.activo !== false;
              const pito = (a.partidos ?? 0) > 0;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p translate="no" className={`break-words font-semibold ${activo ? "text-navy" : "text-navy/40 line-through"}`}>
                      {a.nombre}
                    </p>
                    <p className="text-xs text-navy/60">
                      {pito ? `${a.partidos} ${a.partidos === 1 ? "partido" : "partidos"}` : "Sin partidos todavía"}
                    </p>
                  </div>
                  {!activo && <Badge tone="muted">Desactivado</Badge>}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" size="sm" onClick={() => renombrar(a)}>
                      Corregir nombre
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        hacer(
                          () => arbitrosApi.actualizar(a.id, { activo: !activo }),
                          activo ? `${a.nombre} ya no se ofrece para partidos nuevos.` : `${a.nombre} activado.`,
                        )
                      }
                    >
                      {activo ? "Desactivar" : "Activar"}
                    </Button>
                    {!pito && (
                      <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => borrar(a)}>
                        Borrar
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <p className="text-xs text-navy/50">
        Un árbitro que ya pitó no se puede borrar (está en las actas): desactívalo y deja de aparecer en la planilla.
      </p>
    </div>
  );
}
