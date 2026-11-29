import { useMemo, useState, type FormEvent } from "react";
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

/** Texto sin tildes y en minúsculas, para buscar "itagui" y encontrar "ITAGÜÍ". */
const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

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
  const [busqueda, setBusqueda] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState<Categoria | "">("");

  const todos = data ?? [];
  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return todos.filter(
      (e) =>
        (!filtroCategoria || e.categoria === filtroCategoria) &&
        (!q || normalizar(e.nombre).includes(q)),
    );
  }, [todos, busqueda, filtroCategoria]);
  const hayFiltros = Boolean(busqueda.trim() || filtroCategoria);
  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroCategoria("");
  };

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

      {todos.length > 0 && (
        <Card className="p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Buscar equipo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej: Itagüí"
              type="search"
            />
            <Select
              label="Categoría"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value as Categoria | "")}
              placeholder="Todas"
              options={CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] }))}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-navy/60">
            <span aria-live="polite">
              {hayFiltros
                ? `Mostrando ${visibles.length} de ${todos.length} equipos`
                : `${todos.length} equipos`}
            </span>
            {hayFiltros && (
              <Button variant="ghost" size="sm" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            )}
          </div>
        </Card>
      )}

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
      ) : visibles.length === 0 ? (
        <EmptyState
          title="Ningún equipo coincide"
          message="Prueba con otro nombre o limpia los filtros para ver todos."
          action={
            <Button variant="outline" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {visibles.map((equipo) => (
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
                    {CATEGORIA_LABEL[equipo.categoria]} · Grupo {equipo.grupo}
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
            maxLength={100}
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
                maxLength={10}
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
