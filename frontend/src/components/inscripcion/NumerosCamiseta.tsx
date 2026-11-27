import { useEffect, useState, type FormEvent } from "react";
import { getErrorMessage } from "../../api/client";
import { inscripcionesApi, type CamisetasEquipo } from "../../api/inscripcionesApi";
import { useAsync } from "../../hooks/useAsync";
import { MAX_CAMISETA } from "../../lib/inscripcion";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ErrorState } from "../ui/ErrorState";
import { LoadingState } from "../ui/LoadingState";

/** Qué está mal en la lista de números, o null si se puede guardar. */
export function errorNumeros(valores: Record<number, string>, nombres: Record<number, string>): string | null {
  const dueno = new Map<number, number>();
  for (const [id, texto] of Object.entries(valores)) {
    if (texto.trim() === "") continue;
    const n = Number(texto);
    if (!Number.isInteger(n) || n < 1 || n > MAX_CAMISETA) {
      return `El número de ${nombres[Number(id)]} va de 1 a ${MAX_CAMISETA}, o déjalo vacío.`;
    }
    const otro = dueno.get(n);
    if (otro !== undefined) return `El número ${n} está repetido: ${nombres[otro]} y ${nombres[Number(id)]}.`;
    dueno.set(n, Number(id));
  }
  return null;
}

/**
 * Números de camiseta del equipo ya aprobado. En balonmano el número no es
 * fijo: el entrenador lo pone o lo cambia aquí entre partidos (no durante uno).
 */
export function NumerosCamiseta({ inscripcionId }: { inscripcionId: number }) {
  const { data, loading, error, reload } = useAsync(() => inscripcionesApi.camisetas(inscripcionId), [inscripcionId]);
  const [guardado, setGuardado] = useState<CamisetasEquipo | null>(null);
  const actual = guardado ?? data;
  const [valores, setValores] = useState<Record<number, string>>({});
  const [aviso, setAviso] = useState<{ tono: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!actual) return;
    setValores(
      Object.fromEntries(actual.jugadores.map((j) => [j.id, j.numero_camiseta == null ? "" : String(j.numero_camiseta)])),
    );
  }, [actual]);

  if (loading) return <LoadingState />;
  if (error || !actual) return <ErrorState message={error ?? "No se pudieron cargar los números."} onRetry={reload} />;

  const nombres = Object.fromEntries(actual.jugadores.map((j) => [j.id, j.nombre]));
  const cambiados = actual.jugadores.filter(
    (j) => (valores[j.id] ?? "") !== (j.numero_camiseta == null ? "" : String(j.numero_camiseta)),
  );
  const sinNumero = actual.jugadores.filter((j) => (valores[j.id] ?? "").trim() === "").length;
  const bloqueado = actual.jugando_ahora;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const problema = errorNumeros(valores, nombres);
    if (problema) {
      setAviso({ tono: "error", texto: problema });
      return;
    }
    setGuardando(true);
    setAviso(null);
    try {
      const res = await inscripcionesApi.guardarCamisetas(
        inscripcionId,
        cambiados.map((j) => ({
          id: j.id,
          numero_camiseta: valores[j.id].trim() === "" ? null : Number(valores[j.id]),
        })),
      );
      setGuardado(res);
      setAviso({ tono: "ok", texto: "¡Listo! Números guardados." });
    } catch (err) {
      setAviso({ tono: "error", texto: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card className="p-4">
      <h2 className="heading text-xl text-navy">Números de camiseta</h2>
      <p className="mt-1 text-sm text-navy/70">
        Ponlos o cámbialos cuando quieras antes de cada partido. Si un jugador todavía no tiene número, déjalo
        vacío: en la planilla sale «s/n».
      </p>
      {bloqueado && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
          Tu equipo está jugando ahora. Podrás cambiar los números cuando termine el partido.
        </p>
      )}
      <form onSubmit={guardar} className="mt-3 space-y-2" noValidate>
        <ul className="divide-y divide-navy/5">
          {actual.jugadores.map((j) => (
            <li key={j.id} className="flex items-center gap-3 py-2">
              <label htmlFor={`camiseta-${j.id}`} translate="no" className="min-w-0 flex-1 break-words text-sm font-medium text-navy">
                {j.nombre}
              </label>
              <input
                id={`camiseta-${j.id}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_CAMISETA}
                placeholder="s/n"
                disabled={bloqueado}
                value={valores[j.id] ?? ""}
                onChange={(e) => {
                  setAviso(null);
                  setValores((v) => ({ ...v, [j.id]: e.target.value }));
                }}
                className="w-20 shrink-0 rounded-lg border border-navy/15 bg-white px-3 py-2 text-center text-base text-navy outline-none focus:border-gold focus:ring-2 focus:ring-gold/30 disabled:opacity-50 sm:text-sm"
              />
            </li>
          ))}
        </ul>
        {aviso && (
          <p
            role={aviso.tono === "error" ? "alert" : "status"}
            className={`rounded-lg px-3 py-2 text-sm ${aviso.tono === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}
          >
            {aviso.texto}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-navy/60">
            {sinNumero === 0 ? "Todos tienen número." : `${sinNumero} sin número todavía.`}
          </p>
          <Button type="submit" loading={guardando} disabled={bloqueado || cambiados.length === 0}>
            Guardar números
          </Button>
        </div>
      </form>
    </Card>
  );
}
