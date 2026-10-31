import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { importacionApi, type ResultadoImportacion } from "../../api/importacionApi";
import { getErrorMessage } from "../../api/client";
import { CATEGORIA_LABEL } from "../../api/types";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Alert, type AlertState } from "../../components/ui/Alert";

/** Si al confirmar el archivo tenía errores, el backend responde 422 con el resultado. */
function resultadoDelError(err: unknown): ResultadoImportacion | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 422) return null;
  const detalle = (err.response.data as { error?: { details?: unknown } })?.error?.details;
  return detalle && typeof detalle === "object" && "errores" in detalle
    ? (detalle as ResultadoImportacion)
    : null;
}

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy font-display text-lg text-cream">
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-navy">{titulo}</h2>
          <div className="mt-2 text-sm text-navy/70">{children}</div>
        </div>
      </div>
    </Card>
  );
}

function Cifra({ valor, label, destacada }: { valor: number; label: string; destacada?: boolean }) {
  return (
    <div className={`rounded-xl p-3 text-center ${destacada ? "bg-gold/15" : "bg-navy/5"}`}>
      <p className="font-display text-2xl text-navy">{valor}</p>
      <p className="text-[11px] uppercase leading-tight tracking-wide text-navy/60">{label}</p>
    </div>
  );
}

export function ImportarAdminPage() {
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const descargar = async () => {
    setDescargando(true);
    try {
      await importacionApi.descargarPlantilla();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setDescargando(false);
    }
  };

  const reiniciar = () => {
    setArchivo(null);
    setResultado(null);
    if (input.current) input.current.value = "";
  };

  const alElegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const elegido = e.target.files?.[0];
    if (!elegido) return;
    setAlert(null);
    setResultado(null);
    setArchivo(elegido);
    setRevisando(true);
    try {
      setResultado(await importacionApi.revisar(elegido));
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
      reiniciar();
    } finally {
      setRevisando(false);
    }
  };

  const confirmar = async () => {
    if (!archivo) return;
    setGuardando(true);
    try {
      const r = await importacionApi.confirmar(archivo);
      setAlert({
        tone: "success",
        message: `¡Listo! Se cargaron ${r.resumen.equipos_nuevos} equipo(s) y ${r.resumen.jugadores_nuevos} jugador(es).`,
      });
      reiniciar();
    } catch (err) {
      // Alguien cambió algo entre la revisión y la confirmación: se muestran
      // los errores nuevos en vez de un mensaje genérico.
      const conErrores = resultadoDelError(err);
      if (conErrores) setResultado({ ...conErrores, importado: false });
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  const hayNuevos =
    !!resultado && resultado.resumen.equipos_nuevos + resultado.resumen.jugadores_nuevos > 0;

  return (
    <div className="space-y-4">
      <SectionTitle>Importar equipos y jugadores</SectionTitle>
      <p className="-mt-2 text-sm text-navy/60">
        Carga la inscripción completa desde un Excel. Primero se revisa sin guardar nada; solo se
        guarda cuando no hay errores, y se guarda todo junto.
      </p>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      <Paso n={1} titulo="Descarga la plantilla">
        <p>
          Trae dos hojas: <strong>Equipos</strong> (equipo, categoría, grupo) y{" "}
          <strong>Jugadores</strong> (equipo, categoría, número, nombre). Funciona con Excel o
          Google Sheets (descargándolo como .xlsx).
        </p>
        <Button className="mt-3" variant="outline" loading={descargando} onClick={descargar}>
          Descargar plantilla
        </Button>
      </Paso>

      <Paso n={2} titulo="Sube el archivo lleno">
        <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-navy/30 px-4 py-3 font-semibold text-navy transition-colors hover:border-gold focus-within:ring-2 focus-within:ring-gold">
          <input
            ref={input}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={alElegir}
            className="sr-only"
            disabled={revisando || guardando}
          />
          {revisando ? "Revisando…" : archivo ? `Cambiar archivo (${archivo.name})` : "Elegir archivo .xlsx"}
        </label>
        <p className="mt-2 text-xs text-navy/50">
          Puedes subir el mismo archivo varias veces: lo que ya está cargado no se duplica.
        </p>
      </Paso>

      {resultado && (
        <Paso n={3} titulo={resultado.valido ? "Revisa y confirma" : "Corrige los errores"}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Cifra valor={resultado.resumen.equipos_nuevos} label="Equipos nuevos" destacada />
            <Cifra valor={resultado.resumen.jugadores_nuevos} label="Jugadores nuevos" destacada />
            <Cifra valor={resultado.resumen.equipos_existentes} label="Equipos ya cargados" />
            <Cifra valor={resultado.resumen.jugadores_ya_cargados} label="Jugadores ya cargados" />
          </div>

          {resultado.advertencias.map((a) => (
            <p key={a} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
              {a}
            </p>
          ))}

          {resultado.errores.length > 0 && (
            <div className="mt-4">
              <p className="font-semibold text-red-700">
                {resultado.total_errores === 1
                  ? "1 error. No se guardó nada."
                  : `${resultado.total_errores} errores. No se guardó nada.`}{" "}
                Corrígelos en el Excel y vuelve a subirlo.
              </p>
              <ul className="mt-2 divide-y divide-red-100 rounded-lg border border-red-200 bg-red-50">
                {resultado.errores.map((e, i) => (
                  <li key={i} className="px-3 py-2 text-red-800">
                    <span className="font-semibold">
                      {e.hoja}
                      {e.fila ? `, fila ${e.fila}` : ""}:
                    </span>{" "}
                    {e.mensaje}
                  </li>
                ))}
              </ul>
              {resultado.total_errores > resultado.errores.length && (
                <p className="mt-1 text-xs text-red-700">
                  …y {resultado.total_errores - resultado.errores.length} más. Corrige estos y
                  vuelve a subirlo para ver el resto.
                </p>
              )}
            </div>
          )}

          {resultado.equipos.length > 0 && (
            <details className="mt-4" open={resultado.valido}>
              <summary className="cursor-pointer font-semibold text-navy">
                Equipos del archivo ({resultado.equipos.length})
              </summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-navy/10 text-xs uppercase text-navy/50">
                      <th className="py-1.5 pr-2">Equipo</th>
                      <th className="py-1.5 pr-2">Categoría</th>
                      <th className="py-1.5 pr-2">Grupo</th>
                      <th className="py-1.5 pr-2 text-right">Jugadores nuevos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.equipos.map((e) => (
                      <tr key={`${e.categoria}-${e.nombre}`} className="border-b border-navy/5">
                        <td className="py-1.5 pr-2 font-medium text-navy">
                          {e.nombre}
                          {e.nuevo && (
                            <span className="ml-2 rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold uppercase text-gold-dark">
                              Nuevo
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pr-2">{CATEGORIA_LABEL[e.categoria]}</td>
                        <td className="py-1.5 pr-2">{e.grupo}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">{e.jugadores_nuevos}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {resultado.valido && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {hayNuevos ? (
                <Button loading={guardando} onClick={confirmar}>
                  Confirmar carga
                </Button>
              ) : (
                <p className="font-semibold text-navy">
                  Todo lo del archivo ya estaba cargado. No hay nada nuevo.
                </p>
              )}
              <Button variant="ghost" onClick={reiniciar} disabled={guardando}>
                Cancelar
              </Button>
            </div>
          )}
        </Paso>
      )}

      <p className="text-xs text-navy/50">
        Para corregir un equipo o jugador ya cargado, edítalo en{" "}
        <Link to="/admin/equipos" className="underline">
          Equipos
        </Link>{" "}
        o{" "}
        <Link to="/admin/jugadores" className="underline">
          Jugadores
        </Link>
        .
      </p>
    </div>
  );
}
