import { useState, type FormEvent } from "react";
import { agendaApi, type ActividadInput } from "../../api/agendaApi";
import { getErrorMessage } from "../../api/client";
import type { ActividadAgenda, TipoActividad } from "../../api/types";
import { TIPOS_ACTIVIDAD, TIPO_ACTIVIDAD_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { formatFecha } from "../../lib/format";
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
import { useDialogo } from "../../components/ui/useDialogo";

interface FormState {
  titulo: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  tipo: TipoActividad;
  ubicacion: string;
  descripcion: string;
  visible: boolean;
}

const VACIO: FormState = {
  titulo: "",
  fecha: "",
  hora_inicio: "",
  hora_fin: "",
  tipo: "CEREMONIA",
  ubicacion: "",
  descripcion: "",
  visible: true,
};

export function ActividadesAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(
    () => agendaApi.listActividades(),
    [],
  );
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<ActividadAgenda | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (a: ActividadAgenda) => {
    setEditando(a);
    setForm({
      titulo: a.titulo,
      fecha: a.fecha,
      hora_inicio: a.hora_inicio,
      hora_fin: a.hora_fin ?? "",
      tipo: a.tipo,
      ubicacion: a.ubicacion ?? "",
      descripcion: a.descripcion ?? "",
      visible: a.visible,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    const payload: ActividadInput = {
      titulo: form.titulo.trim(),
      fecha: form.fecha,
      hora_inicio: form.hora_inicio,
      hora_fin: form.hora_fin || null,
      tipo: form.tipo,
      ubicacion: form.ubicacion.trim() || null,
      descripcion: form.descripcion.trim() || null,
      visible: form.visible,
    };
    try {
      if (editando) {
        await agendaApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Actividad actualizada." });
      } else {
        await agendaApi.create(payload);
        setAlert({ tone: "success", message: "¡Listo! Actividad creada." });
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const [cambiandoVisible, setCambiandoVisible] = useState<number | null>(null);

  const alternarVisible = async (a: ActividadAgenda) => {
    setCambiandoVisible(a.id);
    try {
      await agendaApi.update(a.id, { visible: !a.visible });
      setAlert({
        tone: "success",
        message: a.visible
          ? `«${a.titulo}» quedó oculta al público.`
          : `«${a.titulo}» ya se ve en la agenda pública.`,
      });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setCambiandoVisible(null);
    }
  };

  const eliminar = async (a: ActividadAgenda) => {
    if (
      !(await confirmar({
        titulo: "Eliminar actividad",
        mensaje: `Se eliminará «${a.titulo}» de la agenda.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await agendaApi.remove(a.id);
      setAlert({ tone: "success", message: "Actividad eliminada." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle action={<Button onClick={abrirNuevo}>+ Nueva actividad</Button>}>
        Agenda · Actividades
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin actividades"
          message="Agrega inauguración, congresillo, premiación, etc."
          action={<Button onClick={abrirNuevo}>+ Nueva actividad</Button>}
        />
      ) : (
        <div className="space-y-2">
          {data.map((a) => (
            <Card
              key={a.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold text-navy">
                  <span className="truncate">{a.titulo}</span>
                  {!a.visible && (
                    <span className="shrink-0 rounded-full bg-slate-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      Oculta al público
                    </span>
                  )}
                </p>
                <p className="text-xs text-navy/60">
                  {formatFecha(a.fecha)} · {a.hora_inicio}
                  {a.hora_fin ? `–${a.hora_fin}` : ""} ·{" "}
                  {TIPO_ACTIVIDAD_LABEL[a.tipo]}
                  {a.ubicacion ? ` · ${a.ubicacion}` : ""}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={cambiandoVisible === a.id}
                  onClick={() => alternarVisible(a)}
                  aria-pressed={a.visible}
                  title={
                    a.visible
                      ? "Deja de mostrarla en la agenda pública"
                      : "Muéstrala en la agenda pública"
                  }
                >
                  {a.visible ? "Ocultar" : "Mostrar"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => abrirEdicion(a)}>
                  Editar
                </Button>
                <Button variant="danger" size="sm" onClick={() => eliminar(a)}>
                  Eliminar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar actividad" : "Nueva actividad"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={guardar} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <Input
            label="Título"
            maxLength={150}
            value={form.titulo}
            onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Fecha"
              type="date"
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              required
            />
            <Select
              label="Tipo"
              value={form.tipo}
              onChange={(e) =>
                setForm({ ...form, tipo: e.target.value as TipoActividad })
              }
              options={TIPOS_ACTIVIDAD.map((t) => ({
                value: t,
                label: TIPO_ACTIVIDAD_LABEL[t],
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Hora inicio"
              type="time"
              value={form.hora_inicio}
              onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })}
              required
            />
            <Input
              label="Hora fin (opcional)"
              type="time"
              value={form.hora_fin}
              onChange={(e) => setForm({ ...form, hora_fin: e.target.value })}
            />
          </div>
          <Input
            label="Ubicación (opcional)"
            maxLength={150}
            value={form.ubicacion}
            onChange={(e) => setForm({ ...form, ubicacion: e.target.value })}
          />
          <Input
            label="Descripción (opcional)"
            maxLength={500}
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm text-navy">
            <input
              type="checkbox"
              checked={form.visible}
              onChange={(e) => setForm({ ...form, visible: e.target.checked })}
              className="h-5 w-5 accent-gold"
            />
            Visible en la agenda pública
          </label>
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
