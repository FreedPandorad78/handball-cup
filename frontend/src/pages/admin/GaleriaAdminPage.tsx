import { useState, type FormEvent } from "react";
import { galeriaApi, type GaleriaInput } from "../../api/galeriaApi";
import { getErrorMessage } from "../../api/client";
import type { Categoria, GaleriaFoto } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL, categoriaLabel } from "../../api/types";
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
import { useDialogo } from "../../components/ui/useDialogo";

interface FormState {
  anio: string;
  titulo: string;
  image_url: string;
  descripcion: string;
  categoria: string;
}

const VACIO: FormState = {
  anio: String(new Date().getFullYear()),
  titulo: "",
  image_url: "",
  descripcion: "",
  categoria: "",
};

export function GaleriaAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(() => galeriaApi.list(), []);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<GaleriaFoto | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (foto: GaleriaFoto) => {
    setEditando(foto);
    setForm({
      anio: String(foto.anio),
      titulo: foto.titulo,
      image_url: foto.image_url,
      descripcion: foto.descripcion ?? "",
      categoria: foto.categoria ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const anio = Number(form.anio);
    if (!Number.isInteger(anio)) {
      setFormError("El año debe ser un número.");
      return;
    }
    const payload: GaleriaInput = {
      anio,
      titulo: form.titulo.trim(),
      image_url: form.image_url.trim(),
      descripcion: form.descripcion.trim() ? form.descripcion.trim() : null,
      categoria: (form.categoria || null) as Categoria | null,
    };
    setSaving(true);
    try {
      if (editando) {
        await galeriaApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Foto actualizada." });
      } else {
        await galeriaApi.create(payload);
        setAlert({ tone: "success", message: "¡Listo! Foto agregada." });
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (foto: GaleriaFoto) => {
    if (
      !(await confirmar({
        titulo: "Eliminar foto",
        mensaje: `Se eliminará «${foto.titulo}» de la galería.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await galeriaApi.remove(foto.id);
      setAlert({ tone: "success", message: "Foto eliminada." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle action={<Button onClick={abrirNuevo}>+ Nueva foto</Button>}>
        Galería
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin fotos"
          message="Agrega la primera foto de la galería."
          action={<Button onClick={abrirNuevo}>+ Nueva foto</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {data.map((foto) => (
            <Card key={foto.id} className="flex gap-3 p-3">
              <img
                src={foto.image_url}
                alt={foto.titulo}
                loading="lazy"
                className="h-16 w-16 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-navy">{foto.titulo}</p>
                <p className="text-xs text-navy/60">
                  {foto.anio}
                  {foto.categoria ? ` · ${categoriaLabel(foto.categoria)}` : ""}
                </p>
                <div className="mt-2 flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => abrirEdicion(foto)}>
                    Editar
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => eliminar(foto)}>
                    Eliminar
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar foto" : "Nueva foto"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={guardar} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Año"
              type="number"
              value={form.anio}
              onChange={(e) => setForm({ ...form, anio: e.target.value })}
              required
            />
            <Select
              label="Categoría (opcional)"
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              placeholder="Sin categoría"
              options={CATEGORIAS.map((c) => ({
                value: c,
                label: CATEGORIA_LABEL[c],
              }))}
            />
          </div>
          <Input
            label="Título"
            maxLength={150}
            value={form.titulo}
            onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            required
          />
          <Input
            label="URL de la imagen"
            value={form.image_url}
            onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            placeholder="https://…"
            required
          />
          <Input
            label="Descripción (opcional)"
            maxLength={500}
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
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
