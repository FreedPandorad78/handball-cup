import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { partidosApi, type PartidoInput } from "../../api/partidosApi";
import { equiposApi } from "../../api/equiposApi";
import { planillerosApi } from "../../api/planillerosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { getErrorMessage } from "../../api/client";
import type { Categoria, EstadoPartido, Partido, RolMesa } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../hooks/useAuth";
import { formatFecha, hoyLocal } from "../../lib/format";
import { GRUPO_FASE_FINAL, esFaseDeGrupos, faseLabel, minutosExclusion, opcionesFase } from "../../lib/fases";
import { MinutosExclusionContext } from "../../components/handball/MarcaEvento";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { Modal } from "../../components/ui/Modal";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { EstadoBadge } from "../../components/ui/Badge";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { useDialogo } from "../../components/ui/useDialogo";
import { RastroEliminados } from "../../components/handball/RastroEliminados";

interface FormState {
  equipo_local_id: string;
  equipo_visitante_id: string;
  fecha: string;
  hora: string;
  cancha: string;
  categoria: Categoria;
  grupo: string;
  fase: string;
  /** Minutos de cada tiempo, como texto del campo. */
  duracion_tiempo: string;
}

/** Un partido que ya empezó solo admite cambios de fecha, hora, cancha y fase. */
const puedeCambiarCruce = (p: Partido | null) => !p || p.estado === "PROGRAMADO";

const ESTADO_LABEL: Record<EstadoPartido, string> = {
  PROGRAMADO: "Programado",
  EN_CURSO: "En curso",
  FINALIZADO: "Finalizado",
};

/** Texto sin tildes y en minúsculas, para buscar "itagui" y encontrar "ITAGÜÍ". */
const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const VACIO: FormState = {
  equipo_local_id: "",
  equipo_visitante_id: "",
  fecha: "",
  hora: "",
  cancha: "",
  categoria: "CADETE_MASCULINO",
  grupo: "A",
  fase: "GRUPOS",
  duracion_tiempo: "30",
};

export function PartidosAdminPage() {
  const equiposReq = useAsync(() => equiposApi.list(), []);
  const partidosReq = useAsync(() => partidosApi.list(), []);

  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Partido | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mesaDe, setMesaDe] = useState<Partido | null>(null);
  const [auditoriaDe, setAuditoriaDe] = useState<Partido | null>(null);
  const { confirmar, pedirTexto, dialogo } = useDialogo();
  // Reabrir un acta cerrada es solo del ADMIN (el organizador no puede).
  const { isAdmin } = useAuth();

  // Semis, final, 3.er puesto: equipos de grupos distintos (A1 vs B2), sin grupo.
  const faseFinal = !esFaseDeGrupos(form.fase);
  // El grupo se usa como clave de los equipos elegibles: normalizado siempre.
  const grupoNormalizado = faseFinal ? "" : form.grupo.trim().toUpperCase();

  const equipos = equiposReq.data ?? [];
  const equipoMap = useMemo(
    () => new Map(equipos.map((e) => [e.id, e.nombre])),
    [equipos],
  );
  const nombre = (id: number) => equipoMap.get(id) ?? `Equipo #${id}`;

  // Filtros de la lista (en el cliente: la lista ya viene completa).
  const [filtroCategoria, setFiltroCategoria] = useState<Categoria | "">("");
  const [filtroEstado, setFiltroEstado] = useState<EstadoPartido | "">("");
  const [filtroFecha, setFiltroFecha] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const hayFiltros = Boolean(filtroCategoria || filtroEstado || filtroFecha || busqueda);
  const limpiarFiltros = () => {
    setFiltroCategoria("");
    setFiltroEstado("");
    setFiltroFecha("");
    setBusqueda("");
  };

  const todos = partidosReq.data ?? [];
  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return todos.filter(
      (p) =>
        (!filtroCategoria || p.categoria === filtroCategoria) &&
        (!filtroEstado || p.estado === filtroEstado) &&
        (!filtroFecha || p.fecha === filtroFecha) &&
        (!q ||
          normalizar(
            `${nombre(p.equipo_local_id)} ${nombre(p.equipo_visitante_id)} ${p.cancha ?? ""}`,
          ).includes(q)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos, filtroCategoria, filtroEstado, filtroFecha, busqueda, equipoMap]);

  const abrirNuevo = () => {
    setEditando(null);
    setForm(VACIO);
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEditar = (p: Partido) => {
    setEditando(p);
    setForm({
      equipo_local_id: String(p.equipo_local_id),
      equipo_visitante_id: String(p.equipo_visitante_id),
      fecha: p.fecha,
      // El backend devuelve "HH:MM:SS"; el input de hora espera "HH:MM".
      hora: p.hora.slice(0, 5),
      cancha: p.cancha ?? "",
      categoria: p.categoria,
      grupo: p.grupo || "A",
      fase: p.fase ?? "",
      duracion_tiempo: String(p.duracion_tiempo),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const cruceEditable = puedeCambiarCruce(editando);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.equipo_local_id || !form.equipo_visitante_id) {
      setFormError("Selecciona ambos equipos.");
      return;
    }
    if (form.equipo_local_id === form.equipo_visitante_id) {
      setFormError("El equipo local y visitante deben ser distintos.");
      return;
    }

    const duracion = Number(form.duracion_tiempo);
    if (cruceEditable && (!Number.isInteger(duracion) || duracion < 5 || duracion > 45)) {
      setFormError("Los minutos de cada tiempo van de 5 a 45.");
      return;
    }

    const payload: PartidoInput = {
      equipo_local_id: Number(form.equipo_local_id),
      equipo_visitante_id: Number(form.equipo_visitante_id),
      fecha: form.fecha,
      hora: form.hora,
      cancha: form.cancha.trim(),
      categoria: form.categoria,
      grupo: faseFinal ? GRUPO_FASE_FINAL : form.grupo.trim().toUpperCase() || "A",
      fase: form.fase.trim(),
      duracion_tiempo: duracion,
    };

    setSaving(true);
    try {
      if (editando) {
        // Con el partido ya empezado solo viaja lo reprogramable: el backend
        // rechaza cambiar equipos, categoría o grupo de un partido con acta.
        const { fecha, hora, cancha, fase } = payload;
        await partidosApi.update(
          editando.id,
          cruceEditable ? payload : { fecha, hora, cancha, fase },
        );
        setAlert({ tone: "success", message: "Partido actualizado." });
      } else {
        await partidosApi.create(payload);
        setAlert({ tone: "success", message: "Partido creado." });
      }
      setModalOpen(false);
      partidosReq.reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const iniciar = async (p: Partido) => {
    try {
      await partidosApi.iniciar(p.id);
      setAlert({
        tone: "success",
        message: "¡Partido iniciado! Regístralo desde la planilla en vivo.",
      });
      partidosReq.reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const reabrir = async (p: Partido) => {
    const motivo = await pedirTexto({
      titulo: "Reabrir acta",
      mensaje: (
        <>
          El partido vuelve a <strong>EN CURSO</strong>, deja de verse al
          público y vas a poder corregir los eventos desde la planilla. Después
          hay que finalizarlo de nuevo.
        </>
      ),
      label: "Motivo (queda registrado en las observaciones)",
      placeholder: "Ej: gol mal asignado en el minuto 24",
      requerido: true,
      confirmar: "Reabrir",
      tono: "secondary",
    });
    if (!motivo) return;
    try {
      await partidosApi.reabrir(p.id, motivo);
      setAlert({
        tone: "success",
        message:
          "Acta reabierta. Corrige los eventos en la planilla y vuelve a finalizar el partido.",
      });
      partidosReq.reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  const eliminar = async (p: Partido) => {
    if (
      !(await confirmar({
        titulo: "Eliminar partido",
        mensaje: `Se eliminará ${nombre(p.equipo_local_id)} vs ${nombre(p.equipo_visitante_id)} y todo lo que tenga registrado.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await partidosApi.remove(p.id);
      setAlert({ tone: "success", message: "Partido eliminado." });
      partidosReq.reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  // Equipos ELEGIBLES: solo los inscritos en la categoría + grupo del partido.
  // Antes se cargaba la lista global (51 equipos, con nombres repetidos entre
  // categorías) y elegir mal era lo normal, no la excepción.
  //
  // Cada respuesta va marcada con la categoría y el grupo que pidió. Mientras
  // llega la de una categoría nueva, useAsync sigue mostrando la anterior, y el
  // selector borra solo la selección que no está en sus opciones: al abrir
  // "Editar" se perdían los equipos del partido.
  const claveElegibles = `${form.categoria}|${grupoNormalizado}`;
  const elegiblesReq = useAsync(
    () =>
      form.categoria && (faseFinal || grupoNormalizado)
        ? equiposApi
            .elegibles(form.categoria, faseFinal ? undefined : grupoNormalizado)
            .then((lista) => ({ clave: claveElegibles, lista }))
        : Promise.resolve({ clave: claveElegibles, lista: [] }),
    [claveElegibles],
  );
  const elegiblesAlDia =
    elegiblesReq.data?.clave === claveElegibles ? elegiblesReq.data.lista : null;
  const elegibles = elegiblesAlDia ?? [];
  const cargandoElegibles = elegiblesAlDia === null;
  const equiposListos = Boolean(form.categoria && (faseFinal || grupoNormalizado));

  const opcionDe = (e: (typeof equipos)[number]) => ({
    value: String(e.id),
    label: e.nombre,
    hint: `${CATEGORIA_LABEL[e.categoria]} · Grupo ${e.grupo}`,
  });

  // Mientras carga, el selector conserva el equipo ya elegido.
  const opcionesDe = (elegido: string, otro: string) =>
    cargandoElegibles
      ? equipos.filter((e) => String(e.id) === elegido).map(opcionDe)
      : elegibles.filter((e) => String(e.id) !== otro).map(opcionDe);

  // Cada select excluye al equipo ya elegido en el otro.
  const opcionesLocal = opcionesDe(form.equipo_local_id, form.equipo_visitante_id);
  const opcionesVisitante = opcionesDe(form.equipo_visitante_id, form.equipo_local_id);

  return (
    <div className="space-y-4">
      <SectionTitle
        action={
          <Button onClick={abrirNuevo} disabled={equipos.length < 2}>
            + Nuevo partido
          </Button>
        }
      >
        Partidos
      </SectionTitle>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {todos.length > 0 && (
        <Card className="p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Buscar equipo o cancha"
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
            <Select
              label="Estado"
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value as EstadoPartido | "")}
              placeholder="Todos"
              options={(Object.keys(ESTADO_LABEL) as EstadoPartido[]).map((e) => ({
                value: e,
                label: ESTADO_LABEL[e],
              }))}
            />
            <Input
              label="Fecha"
              type="date"
              value={filtroFecha}
              onChange={(e) => setFiltroFecha(e.target.value)}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-navy/60">
            <span aria-live="polite">
              {hayFiltros
                ? `Mostrando ${visibles.length} de ${todos.length} partidos`
                : `${todos.length} partidos`}
            </span>
            <div className="flex items-center gap-2">
              {hayFiltros && (
                <Button variant="ghost" size="sm" onClick={limpiarFiltros}>
                  Limpiar filtros
                </Button>
              )}
              {/* Planillas físicas en blanco de un día, para la mesa. Toma la
                  fecha y la categoría del filtro; sin fecha, las de hoy. */}
              <Link
                to={`/admin/planillas-fisicas?${new URLSearchParams({
                  fecha: filtroFecha || hoyLocal(),
                  ...(filtroCategoria ? { categoria: filtroCategoria } : {}),
                }).toString()}`}
                className="rounded-lg border border-navy/20 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-navy/5"
                title="Planillas de juego en blanco para imprimir, una hoja por partido"
              >
                🖨 Planillas {filtroFecha ? "de ese día" : "de hoy"}
              </Link>
            </div>
          </div>
        </Card>
      )}

      {/* El error va antes que "faltan equipos": con la carga fallida la lista
          queda vacía y parecía que había que crear equipos. */}
      {equiposReq.error ? (
        <ErrorState message={equiposReq.error} onRetry={equiposReq.reload} />
      ) : equipos.length < 2 && !equiposReq.loading ? (
        <EmptyState
          title="Faltan equipos"
          message="Necesitas al menos dos equipos para crear un partido."
        />
      ) : partidosReq.loading ? (
        <LoadingState />
      ) : partidosReq.error ? (
        <ErrorState message={partidosReq.error} onRetry={partidosReq.reload} />
      ) : todos.length === 0 ? (
        <EmptyState title="Sin partidos" message="Crea el primer partido del fixture." />
      ) : visibles.length === 0 ? (
        <EmptyState
          title="Ningún partido coincide"
          message="Prueba con otros filtros o límpialos para ver todos."
        />
      ) : (
        <div className="space-y-2">
          {visibles.map((p) => (
            <Card key={p.id} className="p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy">
                    {nombre(p.equipo_local_id)}{" "}
                    <span className="text-navy/40">vs</span>{" "}
                    {nombre(p.equipo_visitante_id)}
                  </p>
                  <p className="text-xs text-navy/60">
                    {formatFecha(p.fecha)} · {p.hora}
                    {p.cancha ? ` · ${p.cancha}` : ""} ·{" "}
                    {CATEGORIA_LABEL[p.categoria]}
                    {p.fase ? ` · ${faseLabel(p.fase)}` : ""}
                    {p.estado === "FINALIZADO" &&
                      ` · ${p.goles_local}-${p.goles_visitante}`}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-navy/50">
                    Mesa:{" "}
                    {p.planilleros.length > 0 ? (
                      // Mesa de 1 o 2 (2026-11-29): el principal primero; el segundo, «respaldo».
                      [...p.planilleros]
                        .sort((x, y) => x.rol.localeCompare(y.rol))
                        .map((m) => (m.rol === "CRONOMETRISTA" ? `${m.nombre} (respaldo)` : m.nombre))
                        .join(" · ")
                    ) : (
                      <span className="font-semibold text-amber-700">
                        sin asignar
                      </span>
                    )}
                  </p>
                </div>
                <EstadoBadge estado={p.estado} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => abrirEditar(p)}
                  title={
                    p.estado === "PROGRAMADO"
                      ? "Cambia equipos, fecha, hora, cancha o fase"
                      : "Cambia fecha, hora, cancha o fase"
                  }
                >
                  Editar
                </Button>
                {p.estado !== "FINALIZADO" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMesaDe(p)}
                    title="Asigna quién planilla el partido"
                  >
                    Mesa
                  </Button>
                )}
                <Link
                  to={`/admin/partidos/${p.id}/planilla-fisica`}
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-navy/70 hover:bg-navy/5"
                  title="Planilla de juego en blanco para llenar a mano en la mesa"
                >
                  Planilla física
                </Link>
                {p.estado === "PROGRAMADO" && (
                  <Button size="sm" variant="success" onClick={() => iniciar(p)}>
                    Iniciar
                  </Button>
                )}
                {p.estado === "EN_CURSO" && (
                  <span className="text-xs text-navy/50">
                    Finaliza desde la planilla en vivo →
                  </span>
                )}
                {p.estado !== "PROGRAMADO" && (
                  <>
                    <Link
                      to={`/admin/partidos/${p.id}/acta`}
                      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-navy/70 hover:bg-navy/5"
                      title="Acta imprimible para firmar o guardar como PDF"
                    >
                      Acta
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setAuditoriaDe(p)}
                      title="Qué se eliminó del acta, quién lo anotó y quién lo quitó"
                    >
                      Auditoría
                    </Button>
                  </>
                )}
                {p.estado === "FINALIZADO" && (
                  <>
                    <Link
                      to={`/partidos/${p.id}`}
                      state={{ desde: "/admin/partidos" }}
                      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gold-dark hover:bg-navy/5"
                    >
                      Ver detalle
                    </Link>
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => reabrir(p)}
                        title="Vuelve el partido a EN CURSO para corregir el acta"
                      >
                        Reabrir acta
                      </Button>
                    )}
                  </>
                )}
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
        title={editando ? "Editar partido" : "Nuevo partido"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={guardar} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          {!cruceEditable && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Este partido ya empezó: solo puedes cambiar fecha, hora, cancha y
              fase. Los equipos, la categoría y el grupo quedan fijos para no
              descuadrar el acta.
            </p>
          )}
          {/* 1) Categoría y grupo definen qué equipos son elegibles. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Categoría"
              value={form.categoria}
              onChange={(e) =>
                setForm({
                  ...form,
                  categoria: e.target.value as Categoria,
                  equipo_local_id: "",
                  equipo_visitante_id: "",
                })
              }
              options={CATEGORIAS.map((c) => ({
                value: c,
                label: CATEGORIA_LABEL[c],
              }))}
              disabled={!cruceEditable}
            />
            <Select
              label="Fase"
              value={form.fase}
              onChange={(e) => {
                const final = !esFaseDeGrupos(e.target.value);
                // Al pasar de grupos a fase final (o al revés) cambian los equipos que se pueden elegir.
                setForm(
                  final === faseFinal
                    ? { ...form, fase: e.target.value }
                    : { ...form, fase: e.target.value, equipo_local_id: "", equipo_visitante_id: "" },
                );
              }}
              options={opcionesFase(form.fase)}
              required
            />
            {faseFinal ? (
              <p className="self-end rounded-lg bg-gold/10 px-3 py-2 text-sm text-navy sm:col-span-2">
                Fase final: elige equipos de cualquier grupo de la categoría (por ejemplo, 1.º del A contra 2.º del B).
              </p>
            ) : (
              <Input
                label="Grupo"
                maxLength={10}
                disabled={!cruceEditable}
                value={form.grupo}
                onChange={(e) =>
                  setForm({
                    ...form,
                    grupo: e.target.value,
                    equipo_local_id: "",
                    equipo_visitante_id: "",
                  })
                }
                placeholder="A"
                required
              />
            )}
          </div>

          {/* 2) Equipos: solo los elegibles de esa categoría + grupo. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SearchableSelect
              label="Equipo local"
              value={form.equipo_local_id}
              onChange={(v) => setForm({ ...form, equipo_local_id: v })}
              options={opcionesLocal}
              disabled={!cruceEditable || !equiposListos || cargandoElegibles}
              disabledHint={
                cruceEditable ? "Elige categoría y grupo primero" : "No se puede cambiar"
              }
              emptyMessage="Sin equipos elegibles"
            />
            <SearchableSelect
              label="Equipo visitante"
              value={form.equipo_visitante_id}
              onChange={(v) => setForm({ ...form, equipo_visitante_id: v })}
              options={opcionesVisitante}
              disabled={!cruceEditable || !equiposListos || cargandoElegibles}
              disabledHint={
                cruceEditable ? "Elige categoría y grupo primero" : "No se puede cambiar"
              }
              emptyMessage="Sin equipos elegibles"
            />
          </div>
          {cruceEditable && equiposListos && !cargandoElegibles && (
            <p className="-mt-2 text-xs text-navy/60">
              {elegibles.length} equipo{elegibles.length === 1 ? "" : "s"}{" "}
              inscrito{elegibles.length === 1 ? "" : "s"} en{" "}
              {CATEGORIA_LABEL[form.categoria]}
              {faseFinal ? "" : ` · Grupo ${grupoNormalizado}`}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Fecha"
              type="date"
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              required
            />
            <Input
              label="Hora"
              type="time"
              value={form.hora}
              onChange={(e) => setForm({ ...form, hora: e.target.value })}
              required
            />
          </div>
          <Input
            label="Cancha"
            maxLength={100}
            value={form.cancha}
            onChange={(e) => setForm({ ...form, cancha: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Input
                label="Minutos de cada tiempo"
                type="number"
                inputMode="numeric"
                min={5}
                max={45}
                value={form.duracion_tiempo}
                onChange={(e) => setForm({ ...form, duracion_tiempo: e.target.value })}
                disabled={!cruceEditable}
                required
              />
              <p className="mt-1 text-xs text-navy/60">
                {cruceEditable
                  ? `Referencia: partido de ${2 * (Number(form.duracion_tiempo) || 0)} minutos. La planilla no corta ahí: si se alarga o se recorta, se registra igual.`
                  : "Ya empezó: los minutos de cada tiempo no se cambian."}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {editando ? "Guardar cambios" : "Crear"}
            </Button>
          </div>
        </form>
      </Modal>

      {dialogo}

      <MesaModal
        partido={mesaDe}
        onCerrar={() => setMesaDe(null)}
        onGuardado={(msg) => {
          setMesaDe(null);
          setAlert({ tone: "success", message: msg });
          partidosReq.reload();
        }}
      />

      <AuditoriaModal
        partido={auditoriaDe}
        onCerrar={() => setAuditoriaDe(null)}
      />
    </div>
  );
}

/**
 * Qué se eliminó del acta de un partido.
 *
 * El backend hace borrado lógico: los eventos quitados siguen guardados con
 * quién los anotó y quién los borró. Esta es la única vista que los muestra;
 * sin ella el rastro existiría solo en la base y no serviría para resolver
 * una impugnación, que es justamente para lo que se guarda.
 */
function AuditoriaModal({
  partido,
  onCerrar,
}: {
  partido: Partido | null;
  onCerrar: () => void;
}) {
  // Los nombres de jugador se resuelven en el cliente, igual que en
  // EventTimeline: el acta trae jugador_id y no el nombre.
  const datosReq = useAsync(async () => {
    if (!partido) return null;
    const acta = await partidosApi.acta(partido.id, { incluirEliminados: true });
    const [local, visitante] = await Promise.all([
      jugadoresApi.list({ equipo_id: partido.equipo_local_id }),
      jugadoresApi.list({ equipo_id: partido.equipo_visitante_id }),
    ]);
    return { acta, jugadores: [...local, ...visitante] };
  }, [partido?.id]);

  if (!partido) return null;

  const equipos = [partido.equipo_local, partido.equipo_visitante].filter(
    (e): e is NonNullable<typeof e> => Boolean(e),
  );

  return (
    <Modal open title="Auditoría del acta" onClose={onCerrar}>
      <p className="mb-3 text-sm text-navy/70">
        {partido.equipo_local?.nombre} vs {partido.equipo_visitante?.nombre}
      </p>

      {datosReq.loading && <LoadingState label="Cargando el rastro…" />}
      {datosReq.error && (
        <ErrorState message={datosReq.error} onRetry={datosReq.reload} />
      )}
      {datosReq.data && (
        <MinutosExclusionContext.Provider value={minutosExclusion(partido.fase)}>
          <RastroEliminados
            eventos={datosReq.data.acta.eventos}
            jugadores={datosReq.data.jugadores}
            equipos={equipos}
          />
        </MinutosExclusionContext.Provider>
      )}

      <div className="mt-4 flex justify-end">
        <Button variant="outline" onClick={onCerrar}>
          Cerrar
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Asigna la mesa de un partido: 1 planillero y, opcional, un respaldo.
 *
 * Son los dos planilleros que trabajan el partido y los que firman el acta al
 * cerrarla. Además de la firma, la asignación es lo que limita a cada
 * planillero a los partidos que le tocan: sin mesa, el partido queda abierto a
 * cualquiera de ellos.
 */
function MesaModal({
  partido,
  onCerrar,
  onGuardado,
}: {
  partido: Partido | null;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const planillerosReq = useAsync(() => planillerosApi.list(), []);
  const [anotador, setAnotador] = useState("");
  const [cronometrista, setCronometrista] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Al abrir el modal se precarga la mesa que ya tenga el partido.
  useEffect(() => {
    if (!partido) return;
    const buscar = (rol: RolMesa) =>
      partido.planilleros.find((m) => m.rol === rol);
    setAnotador(String(buscar("ANOTADOR")?.planillero_id ?? ""));
    setCronometrista(String(buscar("CRONOMETRISTA")?.planillero_id ?? ""));
    setError(null);
  }, [partido]);

  if (!partido) return null;

  const activos = (planillerosReq.data ?? []).filter((p) => p.activo);
  const opciones = (excluir: string) =>
    activos
      .filter((p) => String(p.id) !== excluir)
      .map((p) => ({ value: String(p.id), label: p.nombre }));

  const guardar = async () => {
    if (!anotador) {
      setError("Elige al planillero del partido.");
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await planillerosApi.asignarMesa(partido.id, [
        { planillero_id: Number(anotador), rol: "ANOTADOR" },
        ...(cronometrista ? [{ planillero_id: Number(cronometrista), rol: "CRONOMETRISTA" as const }] : []),
      ]);
      onGuardado("Mesa asignada.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal open title="Mesa del partido" onClose={onCerrar}>
      <div className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {planillerosReq.loading ? (
          <LoadingState />
        ) : activos.length < 1 ? (
          <EmptyState
            title="Faltan planilleros"
            message="Necesitas al menos un planillero activo. Créalo en Planilleros."
          />
        ) : (
          <>
            <Select
              label="Planillero"
              value={anotador}
              onChange={(e) => setAnotador(e.target.value)}
              placeholder="Selecciona…"
              options={opciones(cronometrista)}
            />
            <Select
              label="Segundo planillero (opcional)"
              value={cronometrista}
              onChange={(e) => setCronometrista(e.target.value)}
              options={[{ value: "", label: "Ninguno" }, ...opciones(anotador)]}
            />
            <p className="text-xs text-navy/60">
              Uno solo alcanza: anota todo el partido. El segundo es respaldo (si se le
              apaga el celular, o para turnarse); lo mejor es que anote solo uno a la vez.
              El acta se firma con sus nombres.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onCerrar}>
                Cancelar
              </Button>
              <Button onClick={guardar} loading={guardando}>
                Guardar mesa
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
