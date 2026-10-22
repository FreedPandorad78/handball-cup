import { useState, type FormEvent } from "react";
import { equiposApi, type EquipoInput } from "../../api/equiposApi";
import { getErrorMessage } from "../../api/client";
import type { Categoria, Equipo } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Modal } from "../../components/ui/Modal";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { TeamCrest } from "../../components/handball/TeamCrest";
import { useDialogo } from "../../components/ui/useDialogo";

const VACIO: EquipoInput = {
  nombre: "",
  categoria: "CADETE_MASCULINO",
  logo_url: "",
  grupo: "A",
};

export function EquiposAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(() => equiposApi.list(), []);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Equipo | null>(null);
  const [form, setForm] = useState<EquipoInput>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (equipo: Equipo) => {
    setEditando(equipo);
    setForm({
      nombre: equipo.nombre,
      categoria: equipo.categoria,
      logo_url: equipo.logo_url ?? "",
      grupo: equipo.grupo ?? "A",
      anio_edicion: equipo.anio_edicion,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload: EquipoInput = {
      ...form,
      logo_url: form.logo_url?.trim() ? form.logo_url.trim() : null,
    };
    try {
      if (editando) {
        await equiposApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Equipo actualizado." });
      } else {
        await equiposApi.create(payload);
        setAlert({ tone: "success", message: "Equipo creado." });
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (equipo: Equipo) => {
    if (
      !(await confirmar({
        titulo: "Eliminar equipo",
        mensaje: `Se eliminará «${equipo.nombre}». No se puede si tiene jugadores o partidos asociados.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await equiposApi.remove(equipo.id);
      setAlert({ tone: "success", message: "Equipo eliminado." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle action={<Button onClick={abrirNuevo}>+ Nuevo equipo</Button>}>
        Equipos
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin equipos"
          message="Crea el primer equipo del torneo."
          action={<Button onClick={abrirNuevo}>+ Nuevo equipo</Button>}
        />
      ) : (
        <div className="space-y-2">
          {data.map((equipo) => (
            <Card
              key={equipo.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <TeamCrest
                  nombre={equipo.nombre}
                  logoUrl={equipo.logo_url}
                  color={equipo.color}
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy">
                    {equipo.nombre}
                  </p>
                  <p className="text-xs text-navy/60">
                    {CATEGORIA_LABEL[equipo.categoria]}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => abrirEdicion(equipo)}
                >
                  Editar
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => eliminar(equipo)}
                >
                  Eliminar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar equipo" : "Nuevo equipo"}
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
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            required
          />
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <Select
              label="Categoría"
              value={form.categoria}
              onChange={(e) =>
                setForm({ ...form, categoria: e.target.value as Categoria })
              }
              options={CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] }))}
            />
            <div className="w-24">
              <Input
                label="Grupo"
                value={form.grupo ?? "A"}
                onChange={(e) => setForm({ ...form, grupo: e.target.value })}
                placeholder="A"
              />
            </div>
          </div>
          <Input
            label="URL del logo (opcional)"
            value={form.logo_url ?? ""}
            onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
            placeholder="https://…"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setModalOpen(false)}
            >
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
