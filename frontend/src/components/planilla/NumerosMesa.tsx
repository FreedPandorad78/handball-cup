import { useEffect, useState } from "react";
import { getErrorMessage } from "../../api/client";
import { partidosApi } from "../../api/partidosApi";
import type { Jugador } from "../../api/types";
import { errorNumeros } from "../inscripcion/NumerosCamiseta";
import { MAX_CAMISETA } from "../../lib/inscripcion";
import { Button } from "../ui/Button";

/**
 * La mesa pone o corrige los números de camiseta desde la planilla: en
 * balonmano el número puede cambiar y es la mesa la que ve la camiseta en
 * cancha. Los goles ya anotados no cambian (van ligados al jugador).
 */
export function NumerosMesa({
  partidoId,
  equipos,
  onGuardado,
}: {
  partidoId: number;
  equipos: { nombre: string; jugadores: Jugador[] }[];
  onGuardado: () => Promise<void> | void;
}) {
  const todos = equipos.flatMap((e) => e.jugadores);
  const inicial = () =>
    Object.fromEntries(todos.map((j) => [j.id, j.numero_camiseta == null ? "" : String(j.numero_camiseta)]));
  const [valores, setValores] = useState<Record<number, string>>(inicial);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const firma = todos.map((j) => `${j.id}:${j.numero_camiseta}`).join(",");
  useEffect(() => setValores(inicial()), [firma]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiados = todos.filter((j) => (valores[j.id] ?? "") !== (j.numero_camiseta == null ? "" : String(j.numero_camiseta)));

  const guardar = async () => {
    setAviso(null);
    // Sin repetir dentro de cada equipo (el mismo número en el rival sí puede).
    for (const e of equipos) {
      const delEquipo = Object.fromEntries(e.jugadores.map((j) => [j.id, valores[j.id] ?? ""]));
      const nombres = Object.fromEntries(e.jugadores.map((j) => [j.id, j.nombre]));
      const problema = errorNumeros(delEquipo, nombres);
      if (problema) return setAviso({ ok: false, texto: problema });
    }
    setGuardando(true);
    try {
      await partidosApi.camisetas(
        partidoId,
        cambiados.map((j) => ({ id: j.id, numero_camiseta: valores[j.id].trim() === "" ? null : Number(valores[j.id]) })),
      );
      await onGuardado();
      setAviso({ ok: true, texto: "Números guardados." });
    } catch (err) {
      setAviso({ ok: false, texto: getErrorMessage(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs text-navy/60">
        Pon el número de la camiseta que tiene cada jugador. Vacío = sin número («s/n»).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {equipos.map((e) => (
          <div key={e.nombre}>
            <p translate="no" className="mb-1 text-sm font-semibold text-navy">{e.nombre}</p>
            <ul className="divide-y divide-navy/5 rounded-lg border border-navy/10 bg-white">
              {e.jugadores.map((j) => (
                <li key={j.id} className="flex items-center gap-2 px-2 py-1.5">
                  <label htmlFor={`num-${j.id}`} translate="no" className="min-w-0 flex-1 break-words text-sm text-navy">
                    {j.nombre}
                  </label>
                  <input
                    id={`num-${j.id}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_CAMISETA}
                    placeholder="s/n"
                    value={valores[j.id] ?? ""}
                    onChange={(ev) => {
                      setAviso(null);
                      setValores((v) => ({ ...v, [j.id]: ev.target.value }));
                    }}
                    className="h-10 w-16 shrink-0 rounded-lg border border-navy/15 bg-white text-center text-base text-navy outline-none focus:border-gold focus:ring-2 focus:ring-gold/30"
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {aviso && (
        <p role={aviso.ok ? "status" : "alert"} className={`text-sm ${aviso.ok ? "text-emerald-700" : "text-red-700"}`}>
          {aviso.texto}
        </p>
      )}
      <Button variant="secondary" size="sm" loading={guardando} disabled={cambiados.length === 0} onClick={guardar}>
        {cambiados.length === 0 ? "Sin cambios" : `Guardar números (${cambiados.length})`}
      </Button>
    </div>
  );
}
