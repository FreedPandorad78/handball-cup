import { useState, type FormEvent } from "react";
import {
  planillerosApi,
  type Planillero,
  type PlanilleroInput,
} from "../../api/planillerosApi";
import { getErrorMessage } from "../../api/client";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { useDialogo } from "../../components/ui/useDialogo";

interface FormState {
  nombre: string;
  username: string;
  password: string;
  activo: boolean;
}

const VACIO: FormState = { nombre: "", username: "", password: "", activo: true };

export function PlanillerosAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(
    () => planillerosApi.list(),
    [],
  );
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Planillero | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (p: Planillero) => {
    setEditando(p);
    setForm({ nombre: p.nombre, username: p.username, password: "", activo: p.activo });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editando) {
        const payload: Partial<PlanilleroInput> = {
          nombre: form.nombre.trim(),
          username: form.username.trim(),
          activo: form.activo,
        };
        if (form.password) payload.password = form.password;
        await planillerosApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Planillero actualizado." });
      } else {
        await planillerosApi.create({
          nombre: form.nombre.trim(),
          username: form.username.trim(),
          password: form.password,
          activo: form.activo,
        });
        setAlert({ tone: "success", message: "¡Listo! Planillero creado." });
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (p: Planillero) => {
    try {
      await planillerosApi.update(p.id, { activo: !p.activo });
      setAlert({
        tone: "success",
        message: p.activo ? "Planillero desactivado." : "Planillero activado.",
      });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const eliminar = async (p: Planillero) => {
    if (
      !(await confirmar({
        titulo: "Eliminar planillero",
        mensaje: `Se eliminará a «${p.nombre}». Si está asignado a la mesa de algún partido, el sistema no lo va a permitir.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await planillerosApi.remove(p.id);
      setAlert({ tone: "success", message: "Planillero eliminado." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle action={<Button onClick={abrirNuevo}>+ Nuevo planillero</Button>}>
        Planilleros
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin planilleros"
          message="Crea usuarios de planillero para registrar en cancha."
          action={<Button onClick={abrirNuevo}>+ Nuevo planillero</Button>}
        />
      ) : (
        <div className="space-y-2">
          {data.map((p) => (
            <Card
              key={p.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-navy">{p.nombre}</p>
                  <Badge tone={p.activo ? "gold" : "muted"}>
                    {p.activo ? "Activo" : "Inactivo"}
                  </Badge>
                </div>
                <p className="text-xs text-navy/60">Usuario: {p.username}</p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => toggleActivo(p)}>
                  {p.activo ? "Desactivar" : "Activar"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => abrirEdicion(p)}>
                  Editar
                </Button>
                <Button variant="danger" size="sm" onClick={() => eliminar(p)}>
                  Eliminar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar planillero" : "Nuevo planillero"}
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
          <Input
            label="Usuario"
            maxLength={80}
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            autoComplete="off"
            required
          />
          {/* El backend exige 8 caracteres (utils/constants.MIN_PASSWORD_PLANILLERO);
              avisarlo acá evita que el admin descubra el límite con un error. */}
          <Input
            label={
              editando
                ? "Nueva contraseña (opcional, mínimo 8 caracteres)"
                : "Contraseña (mínimo 8 caracteres)"
            }
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            autoComplete="new-password"
            minLength={8}
            required={!editando}
          />
          <label className="flex items-center gap-2 text-sm text-navy">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              className="h-4 w-4 accent-gold"
            />
            Activo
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
