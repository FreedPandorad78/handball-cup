import { useState, type FormEvent } from "react";
import { transmisionesApi, type TransmisionInput } from "../../api/transmisionesApi";
import { getErrorMessage } from "../../api/client";
import type { Transmision } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { urlMiniatura } from "../../lib/youtube";
import { COLISEOS, esDeColiseo, transmisionDe, type Coliseo } from "../../lib/coliseos";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Alert, type AlertState } from "../../components/ui/Alert";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { useDialogo } from "../../components/ui/useDialogo";

interface FormState {
  titulo: string;
  url: string;
  en_vivo: boolean;
}

const VACIO: FormState = { titulo: "", url: "", en_vivo: false };

export function TransmisionesAdminPage() {
  const { confirmar, dialogo } = useDialogo();
  const { data, loading, error, reload } = useAsync(() => transmisionesApi.list(), []);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Transmision | null>(null);
  const [form, setForm] = useState<FormState>(VACIO);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState<number | null>(null);

  const abrirNueva = () => {
    setEditando(null);
    // Lo normal es cargarla justo cuando arranca el partido.
    setForm({ ...VACIO, en_vivo: true });
    setFormError(null);
    setModalOpen(true);
  };

  const abrirEdicion = (t: Transmision) => {
    setEditando(t);
    setForm({ titulo: t.titulo, url: t.url, en_vivo: t.en_vivo });
    setFormError(null);
    setModalOpen(true);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: TransmisionInput = {
      titulo: form.titulo.trim(),
      url: form.url.trim(),
      en_vivo: form.en_vivo,
    };
    setSaving(true);
    try {
      if (editando) {
        await transmisionesApi.update(editando.id, payload);
        setAlert({ tone: "success", message: "Transmisión actualizada." });
      } else {
        await transmisionesApi.create(payload);
        setAlert({
          tone: "success",
          message: payload.en_vivo
            ? "¡Listo! Ya aparece EN VIVO en la portada y en Transmisiones."
            : "¡Listo! Video agregado a Transmisiones.",
        });
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const alternarEnVivo = async (t: Transmision) => {
    setCambiando(t.id);
    try {
      await transmisionesApi.update(t.id, { en_vivo: !t.en_vivo });
      setAlert({
        tone: "success",
        message: t.en_vivo
          ? `«${t.titulo}» terminó: queda como video en Transmisiones.`
          : `«${t.titulo}» está EN VIVO en la portada.`,
      });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setCambiando(null);
    }
  };

  const eliminar = async (t: Transmision) => {
    if (
      !(await confirmar({
        titulo: "Eliminar transmisión",
        mensaje: `Se quitará «${t.titulo}» del sitio. El video sigue en YouTube.`,
        confirmar: "Eliminar",
        tono: "danger",
      }))
    )
      return;
    try {
      await transmisionesApi.remove(t.id);
      setAlert({ tone: "success", message: "Transmisión eliminada." });
      reload();
    } catch (err) {
      setAlert({ tone: "error", message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle action={<Button onClick={abrirNueva}>+ Nueva transmisión</Button>}>
        Transmisiones
      </SectionTitle>
      <p className="-mt-2 text-sm text-navy/60">
        Pega el link de YouTube del partido. Mientras esté marcada «En vivo», la
        portada muestra el aviso rojo; al terminar, márcala como terminada y
        queda como video.
      </p>

      <Alert alert={alert} onDismiss={() => setAlert(null)} />

      {data && (
        <section className="space-y-2">
          <h2 className="heading text-xl text-navy">Por cancha</h2>
          <p className="text-sm text-navy/60">
            Pega el link del partido que se está transmitiendo en cada coliseo y
            guarda. Para el siguiente partido, cambia el link y guarda otra vez.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {COLISEOS.map((c) => (
              <CanchaFija
                key={c}
                coliseo={c}
                t={transmisionDe(data, c)}
                onListo={(message) => {
                  setAlert({ tone: "success", message });
                  reload();
                }}
                onError={(message) => setAlert({ tone: "error", message })}
              />
            ))}
          </div>
          <h2 className="heading pt-4 text-xl text-navy">Otros videos</h2>
        </section>
      )}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.filter((t) => !esDeColiseo(t)).length === 0 ? (
        <EmptyState
          title="Sin transmisiones"
          message="Agrega el link de YouTube de la primera transmisión o video."
          action={<Button onClick={abrirNueva}>+ Nueva transmisión</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {data.filter((t) => !esDeColiseo(t)).map((t) => (
            <Card
              key={t.id}
              className={`flex gap-3 p-3 ${t.en_vivo ? "ring-2 ring-red-500" : ""}`}
            >
              <img
                src={urlMiniatura(t.youtube_id)}
                alt=""
                loading="lazy"
                className="h-16 w-28 shrink-0 rounded-lg bg-navy/10 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold leading-tight text-navy">
                  {t.titulo}
                </p>
                {t.en_vivo ? (
                  <p className="mt-1 text-xs font-bold uppercase text-red-600">
                    ● En vivo
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-navy/60">Video</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant={t.en_vivo ? "outline" : "primary"}
                    size="sm"
                    loading={cambiando === t.id}
                    onClick={() => alternarEnVivo(t)}
                    aria-pressed={t.en_vivo}
                  >
                    {t.en_vivo ? "Terminar" : "Poner en vivo"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => abrirEdicion(t)}>
                    Editar
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => eliminar(t)}>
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
        title={editando ? "Editar transmisión" : "Nueva transmisión"}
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
            value={form.titulo}
            onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            placeholder="Ej: Colboy vs Colegio Alemán · Infantil Masculino"
            maxLength={150}
            required
          />
          <Input
            label="Link de YouTube"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            placeholder="https://youtube.com/live/…"
            inputMode="url"
            required
          />
          <label className="flex items-center gap-2 text-sm text-navy">
            <input
              type="checkbox"
              checked={form.en_vivo}
              onChange={(e) => setForm({ ...form, en_vivo: e.target.checked })}
              className="h-5 w-5 accent-gold"
            />
            Está en vivo ahora (sale el aviso en la portada)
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

/** Transmisión fija de un coliseo: solo se le cambia el link. */
function CanchaFija({
  coliseo,
  t,
  onListo,
  onError,
}: {
  coliseo: Coliseo;
  t: Transmision | undefined;
  onListo: (mensaje: string) => void;
  onError: (mensaje: string) => void;
}) {
  const [link, setLink] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const url = link.trim();
    if (!url) return;
    setGuardando(true);
    try {
      if (t) await transmisionesApi.update(t.id, { url, en_vivo: true });
      else await transmisionesApi.create({ titulo: coliseo, url, en_vivo: true });
      setLink("");
      onListo(`${coliseo}: link guardado, ya sale EN VIVO.`);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  const alternar = async () => {
    if (!t) return;
    setGuardando(true);
    try {
      await transmisionesApi.update(t.id, { en_vivo: !t.en_vivo });
      onListo(t.en_vivo ? `${coliseo}: transmisión terminada.` : `${coliseo}: EN VIVO.`);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card className={`space-y-3 p-3 ${t?.en_vivo ? "ring-2 ring-red-500" : ""}`}>
      <div className="flex gap-3">
        {t ? (
          <img
            src={urlMiniatura(t.youtube_id)}
            alt=""
            loading="lazy"
            className="h-16 w-28 shrink-0 rounded-lg bg-navy/10 object-cover"
          />
        ) : (
          <div className="h-16 w-28 shrink-0 rounded-lg bg-navy/10" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight text-navy">{coliseo}</p>
          {t ? (
            <>
              <p className={`mt-1 text-xs font-bold uppercase ${t.en_vivo ? "text-red-600" : "text-navy/50"}`}>
                {t.en_vivo ? "● En vivo" : "Sin transmisión ahora"}
              </p>
              <a
                href={t.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate text-xs text-navy/60 underline"
              >
                {t.url}
              </a>
            </>
          ) : (
            <p className="mt-1 text-xs text-navy/60">Todavía sin link.</p>
          )}
        </div>
      </div>
      <form onSubmit={guardar} className="flex items-end gap-2">
        <div className="flex-1">
          <Input
            label={t ? "Nuevo link de YouTube" : "Link de YouTube"}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://youtube.com/live/…"
            inputMode="url"
          />
        </div>
        <Button type="submit" size="sm" loading={guardando} disabled={!link.trim()}>
          Guardar
        </Button>
      </form>
      {t && (
        <Button variant={t.en_vivo ? "outline" : "primary"} size="sm" onClick={alternar} disabled={guardando}>
          {t.en_vivo ? `Terminar ${coliseo}` : `Poner ${coliseo} en vivo`}
        </Button>
      )}
    </Card>
  );
}
