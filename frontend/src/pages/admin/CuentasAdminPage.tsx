import { useState, type FormEvent } from "react";
import { usuariosApi, type Usuario, type UsuarioInput } from "../../api/usuariosApi";
import { inscripcionesApi, type CuentaEntrenador } from "../../api/inscripcionesApi";
import { numeroWhatsApp } from "../../lib/inscripcion";
import { getErrorMessage } from "../../api/client";
import { useAsync } from "../../hooks/useAsync";
import {
  ROL_CUENTA_AYUDA,
  ROL_LABEL,
  ROLES_CUENTA,
  type RolCuenta,
} from "../../lib/roles";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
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
  rol: RolCuenta;
  password: string;
  activo: boolean;
}

const VACIO: FormState = {
  nombre: "",
  username: "",
  rol: "ORGANIZADOR",
  password: "",
  activo: true,
};

// El backend exige 8 (utils/constants.MIN_PASSWORD_PLANILLERO, misma política).
const MIN_PASSWORD = 8;

const OPCIONES_ROL = ROLES_CUENTA.map((r) => ({ value: r, label: ROL_LABEL[r] }));

/**
 * Cuentas del panel: organizadores, entrenadores y estadísticas. Solo el ADMIN
 * entra acá. Los planilleros siguen en su propia sección.
 */
export function CuentasAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(() => usuariosApi.list(), []);
  // WhatsApp y equipos inscritos de cada entrenador. Si esto falla, la lista
  // de cuentas se ve igual, solo sin esos dos datos.
  const { data: entrenadores, reload: recargarEntrenadores } = useAsync(
    () => inscripcionesApi.entrenadores().catch(() => [] as CuentaEntrenador[]),
    [],
  );
  const datosEntrenador = new Map((entrenadores ?? []).map((e) => [e.id, e]));
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (u: Usuario) => {
    setEditando(u);
    setForm({ nombre: u.nombre, username: u.username, rol: u.rol, password: "", activo: u.activo });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload: UsuarioInput = {
      nombre: form.nombre.trim(),
      username: form.username.trim(),
      rol: form.rol,
      activo: form.activo,
    };
    if (form.password) payload.password = form.password;
    try {
      if (editando) {
        await usuariosApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Cuenta actualizada." });
      } else {
        await usuariosApi.create(payload);
        setAlert({
          tone: "success",
          message: `¡Listo! Cuenta creada. Entrega el usuario «${payload.username.toLowerCase()}» y la contraseña por un medio privado.`,
        });
      }
      setModalOpen(false);
      reload();
      recargarEntrenadores();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (u: Usuario) => {
    try {
      await usuariosApi.update(u.id, { activo: !u.activo });
      setAlert({
        tone: "success",
        message: u.activo
          ? "Cuenta desactivada: su sesión se cierra de inmediato."
          : "Cuenta activada.",
      });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const eliminar = async (u: Usuario) => {
    if (
      !(await confirmar({
        titulo: "Eliminar cuenta",
        mensaje: `Se eliminará la cuenta de «${u.nombre}». Si solo quieres quitarle el acceso por un tiempo, mejor desactívala.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await usuariosApi.remove(u.id);
      setAlert({ tone: "success", message: "Cuenta eliminada." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const nuevo = <Button onClick={abrirNuevo}>+ Nueva cuenta</Button>;

  return (
    <div className="space-y-4">
      <SectionTitle action={nuevo}>Cuentas</SectionTitle>
      <p className="text-sm text-navy/60">
        Usuarios para organizadores, entrenadores y estadísticas. Los planilleros
        se manejan en su propia sección.
      </p>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin cuentas"
          message="Crea las cuentas de los organizadores y de los entrenadores."
          action={nuevo}
        />
      ) : (
        <div className="space-y-6">
          {ROLES_CUENTA.map((rol) => {
            const cuentas = data.filter((u) => u.rol === rol);
            if (cuentas.length === 0) return null;
            return (
              <section key={rol} aria-labelledby={`rol-${rol}`} className="space-y-2">
                <h2 id={`rol-${rol}`} className="text-sm font-semibold uppercase tracking-wide text-navy/70">
                  {ROL_LABEL[rol]} · {cuentas.length}
                </h2>
                {cuentas.map((u) => (
                  <Card key={u.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words font-semibold text-navy">{u.nombre}</p>
                        <Badge tone={u.activo ? "gold" : "muted"}>
                          {u.activo ? "Activa" : "Inactiva"}
                        </Badge>
                      </div>
                      <p className="break-words text-xs text-navy/60">Usuario: {u.username}</p>
                      {u.rol === "DELEGADO" && datosEntrenador.has(u.id) && (
                        <DatosEntrenador cuenta={datosEntrenador.get(u.id)!} />
                      )}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => toggleActivo(u)}>
                        {u.activo ? "Desactivar" : "Activar"}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => abrirEdicion(u)}>
                        Editar
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => eliminar(u)}>
                        Eliminar
                      </Button>
                    </div>
                  </Card>
                ))}
              </section>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editando ? "Editar cuenta" : "Nueva cuenta"}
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
            label="Usuario (sin espacios)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <div className="space-y-1">
            <Select
              label="Rol"
              value={form.rol}
              options={OPCIONES_ROL}
              onChange={(e) => setForm({ ...form, rol: e.target.value as RolCuenta })}
            />
            <p className="text-xs text-navy/60">{ROL_CUENTA_AYUDA[form.rol]}</p>
          </div>
          <Input
            label={
              editando
                ? `Nueva contraseña (opcional, mínimo ${MIN_PASSWORD} caracteres)`
                : `Contraseña (mínimo ${MIN_PASSWORD} caracteres)`
            }
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            required={!editando}
          />
          <label className="flex items-center gap-2 text-sm text-navy">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              className="h-4 w-4 accent-gold"
            />
            Activa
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

/** WhatsApp (con enlace para escribirle) y cuántos equipos lleva inscritos. */
function DatosEntrenador({ cuenta }: { cuenta: CuentaEntrenador }) {
  const numero = numeroWhatsApp(cuenta.telefono);
  const equipos = cuenta.total_inscripciones;
  return (
    <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-navy/70">
      {cuenta.telefono && (
        <span>
          WhatsApp:{" "}
          {numero ? (
            <a
              href={`https://wa.me/${numero}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
              translate="no"
            >
              {cuenta.telefono}
            </a>
          ) : (
            <span translate="no">{cuenta.telefono}</span>
          )}
        </span>
      )}
      <span>
        {equipos === 0
          ? "Sin equipos inscritos todavía"
          : `${equipos} ${equipos === 1 ? "equipo inscrito" : "equipos inscritos"}`}
      </span>
    </p>
  );
}
