import { categoriaLabel } from "../../lib/categories";
import { useMemo, useState, type FormEvent } from "react";
import { jugadoresApi, type JugadorInput } from "../../api/jugadoresApi";
import { equiposApi } from "../../api/equiposApi";
import { getErrorMessage } from "../../api/client";
import type { Equipo, Jugador } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Modal } from "../../components/ui/Modal";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { FilterPills } from "../../components/ui/FilterPills";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { useDialogo } from "../../components/ui/useDialogo";
import { camiseta } from "../../lib/format";

interface FormState {
  nombre: string;
  numero_camiseta: string;
  equipo_id: string;
  foto_url: string;
}

const VACIO: FormState = { nombre: "", numero_camiseta: "", equipo_id: "", foto_url: "" };

export function JugadoresAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const equiposReq = useAsync(() => equiposApi.list(), []);
  const [equipoFiltro, setEquipoFiltro] = useState<number | "">("");

  const jugadoresReq = useAsync(
    () =>
      jugadoresApi.list(
        equipoFiltro ? { equipo_id: equipoFiltro } : {},
      ),
    [equipoFiltro],
  );

  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Jugador | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const equipos = equiposReq.data ?? [];
  const equipoMap = useMemo(
    () => new Map(equipos.map((e) => [e.id, e])),
    [equipos],
  );

  const abrirNuevo = () => {
    setEditando(null);
    setForm({ ...VACIO, equipo_id: equipoFiltro ? String(equipoFiltro) : "" });
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (j: Jugador) => {
    setEditando(j);
    setForm({
      nombre: j.nombre,
      numero_camiseta: j.numero_camiseta == null ? "" : String(j.numero_camiseta),
      equipo_id: String(j.equipo_id),
      foto_url: j.foto_url ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Vacío = sin número («s/n»): en balonmano el número se pone o cambia después.
    const numero = form.numero_camiseta.trim() === "" ? null : Number(form.numero_camiseta);
    const equipoId = Number(form.equipo_id);
    if (!form.equipo_id) {
      setFormError("Selecciona un equipo.");
      return;
    }
    if (numero !== null && (!Number.isInteger(numero) || numero <= 0)) {
      setFormError("El número de camiseta debe ser un entero positivo, o déjalo vacío.");
      return;
    }

    const payload: JugadorInput = {
      nombre: form.nombre.trim(),
      numero_camiseta: numero,
      equipo_id: equipoId,
      foto_url: form.foto_url.trim() ? form.foto_url.trim() : null,
    };

    setSaving(true);
    try {
      if (editando) {
        await jugadoresApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Jugador actualizado." });
      } else {
        await jugadoresApi.create(payload);
        setAlert({ tone: "success", message: "Jugador creado." });
      }
      setModalOpen(false);
      jugadoresReq.reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (j: Jugador) => {
    if (
      !(await confirmar({
        titulo: "Eliminar jugador",
        mensaje: `Se eliminará a «${j.nombre}» del plantel.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await jugadoresApi.remove(j.id);
      setAlert({ tone: "success", message: "Jugador eliminado." });
      jugadoresReq.reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle
        action={
          <Button onClick={abrirNuevo} disabled={equipos.length === 0}>
            + Nuevo jugador
          </Button>
        }
      >
        Jugadores
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {equipos.length > 0 && (
        <FilterPills
          label="Equipo"
          value={equipoFiltro ? String(equipoFiltro) : ""}
          onChange={(v) => setEquipoFiltro(v ? Number(v) : "")}
          options={[
            { value: "", label: "Todos" },
            // Hay equipos con el mismo nombre en varias categorías (Lhesp Brasil).
            ...equipos.map((e) => ({ value: String(e.id), label: `${e.nombre} · ${categoriaLabel(e.categoria)}` })),
          ]}
        />
      )}

      {/* El error va antes que "sin equipos": con la carga fallida la lista
          queda vacía y el admin creía que tenía que crear los equipos. */}
      {equiposReq.error ? (
        <ErrorState message={equiposReq.error} onRetry={equiposReq.reload} />
      ) : equipos.length === 0 && !equiposReq.loading ? (
        <EmptyState
          title="Primero crea equipos"
          message="Necesitas al menos un equipo antes de registrar jugadores."
        />
      ) : jugadoresReq.loading ? (
        <LoadingState />
      ) : jugadoresReq.error ? (
        <ErrorState message={jugadoresReq.error} onRetry={jugadoresReq.reload} />
      ) : !jugadoresReq.data || jugadoresReq.data.length === 0 ? (
        <EmptyState title="Sin jugadores" message="Aún no hay jugadores registrados." />
      ) : (
        <div className="space-y-2">
          {jugadoresReq.data.map((j) => (
            <Card
              key={j.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gold/20 font-display text-navy">
                  {camiseta(j.numero_camiseta)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy">{j.nombre}</p>
                  <p className="truncate text-xs text-navy/60">
                    {equipoMap.get(j.equipo_id)?.nombre ??
                      `Equipo #${j.equipo_id}`}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => abrirEdicion(j)}>
                  Editar
                </Button>
                <Button variant="danger" size="sm" onClick={() => eliminar(j)}>
                  Eliminar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar jugador" : "Nuevo jugador"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={guardar} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <Input
            label="Nombre"
            maxLength={150}
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="N.º camiseta (opcional)"
              type="number"
              min={1}
              value={form.numero_camiseta}
              onChange={(e) =>
                setForm({ ...form, numero_camiseta: e.target.value })
              }
            />
            <Select
              label="Equipo"
              value={form.equipo_id}
              onChange={(e) => setForm({ ...form, equipo_id: e.target.value })}
              placeholder="Selecciona…"
              options={equipos.map((e: Equipo) => ({
                value: String(e.id),
                label: `${e.nombre} · ${categoriaLabel(e.categoria)}`,
              }))}
            />
          </div>
          <Input
            label="URL de la foto (opcional)"
            value={form.foto_url}
            onChange={(e) => setForm({ ...form, foto_url: e.target.value })}
            placeholder="https://…"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {editando ? "Guardar" : "Crear"}
            </Button>
          </div>
        </form>
      </Modal>

      {dialogo}
    </div>
  );
}
