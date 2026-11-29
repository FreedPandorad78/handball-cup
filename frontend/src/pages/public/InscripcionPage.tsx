import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getErrorDetails, getErrorMessage } from "../../api/client";
import { inscripcionesApi } from "../../api/inscripcionesApi";
import { useAsync } from "../../hooks/useAsync";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { errorNombre, errorTelefono, limpiarNombre } from "../../lib/inscripcion";
import { useSitio } from "../../context/SitioContext";
import { panelInicial } from "../../lib/roles";
import { EnlaceGuiaEntrenador } from "../../components/guia/EnlaceGuiaEntrenador";

const pasos = (minimo: number) => [
  ["Crea tu cuenta", "Con tu correo y el código que te dio la organización."],
  ["Agrega a tu equipo", `Tus jugadores (mínimo ${minimo}), tus datos y tus asistentes, con sus fotos.`],
  ["Envíala", "La organización la revisa y te avisa si hay que corregir algo."],
];

const VACIO = { nombre: "", telefono: "", correo: "", password: "", codigo: "" };

function Registro() {
  const { entrarConToken } = useAuth();
  const navigate = useNavigate();
  const [datos, setDatos] = useState(VACIO);
  const [acepta, setAcepta] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = (k: keyof typeof VACIO) => ({
    value: datos[k],
    onChange: (e: { target: { value: string } }) => setDatos((d) => ({ ...d, [k]: e.target.value })),
    error: errores[k],
  });

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const faltan: Record<string, string> = {};
    const errNombre = errorNombre(datos.nombre);
    if (errNombre) faltan.nombre = errNombre;
    const errTelefono = errorTelefono(datos.telefono);
    if (errTelefono) faltan.telefono = errTelefono;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.correo.trim())) {
      faltan.correo = "Escribe un correo válido, por ejemplo nombre@gmail.com.";
    }
    if (datos.password.length < 8) faltan.password = "La contraseña debe tener al menos 8 caracteres.";
    if (!datos.codigo.trim()) faltan.codigo = "Escribe el código del torneo.";
    if (!acepta) faltan.acepta_politica = "Debes aceptar la política de privacidad para continuar.";
    setErrores(faltan);
    if (Object.keys(faltan).length) return;

    setEnviando(true);
    try {
      const res = await inscripcionesApi.registro({
        nombre: datos.nombre.normalize("NFC").trim().split(/\s+/).join(" "),
        telefono: datos.telefono.trim(),
        correo: datos.correo.trim(),
        password: datos.password,
        codigo: datos.codigo.trim(),
        acepta_politica: true,
      });
      const rol = await entrarConToken(res.access_token);
      navigate(panelInicial(rol), { replace: true });
    } catch (err) {
      setErrores(getErrorDetails(err));
      setError(getErrorMessage(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={crear} className="space-y-4" noValidate>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}
      <Input
        label="Tu nombre completo"
        autoComplete="name"
        autoCapitalize="words"
        maxLength={100}
        {...campo("nombre")}
        onChange={(e) => setDatos((d) => ({ ...d, nombre: limpiarNombre(e.target.value) }))}
      />
      <Input
        label="Tu WhatsApp"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="Ej.: +57 300 123 4567"
        ayuda="Empieza con + y el indicativo del país: +57 si es de Colombia."
        maxLength={30}
        {...campo("telefono")}
      />
      <Input
        label="Tu correo (con él vas a entrar)"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        placeholder="nombre@gmail.com"
        {...campo("correo")}
      />
      <PasswordInput
        label="Crea una contraseña"
        autoComplete="new-password"
        ayuda="Mínimo 8 caracteres. Anótala para no olvidarla."
        {...campo("password")}
      />
      <Input
        label="Código del torneo"
        autoComplete="off"
        autoCapitalize="characters"
        placeholder="Te lo dio la organización"
        {...campo("codigo")}
      />
      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-navy">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
            checked={acepta}
            onChange={(e) => setAcepta(e.target.checked)}
          />
          <span>
            Leí y acepto la{" "}
            <Link to="/privacidad" target="_blank" className="font-semibold underline">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        {errores.acepta_politica && <p className="mt-1 text-xs text-red-600">{errores.acepta_politica}</p>}
      </div>
      <Button type="submit" size="lg" fullWidth loading={enviando}>
        Crear cuenta y empezar
      </Button>
    </form>
  );
}

/** «Inscribe tu equipo»: el entrenador crea su cuenta con el código del torneo. */
export function InscripcionPage() {
  const { isAuthenticated, role } = useAuth();
  const { reglas } = useSitio();
  const { data, loading, error, reload } = useAsync(() => inscripcionesApi.estado(), []);

  // El entrenador con sesión va directo a sus equipos.
  if (isAuthenticated && role === "DELEGADO") return <Navigate to="/entrenador" replace />;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="text-center">
        <h1 className="heading text-4xl text-navy">Inscribe tu equipo</h1>
        <p className="mt-1 text-sm text-navy/70">Para entrenadores · Medellín Handball Cup</p>
      </div>

      {loading ? (
        <LoadingState />
      ) : error || !data ? (
        <ErrorState message={error ?? undefined} onRetry={reload} />
      ) : !data.abiertas ? (
        <Card className="p-6 text-center">
          <h2 className="heading text-2xl text-navy">Las inscripciones están cerradas</h2>
          <p className="mt-2 text-sm text-navy/70">
            Cuando se abran, la organización te dará el código del torneo. Si ya creaste tu cuenta,
            puedes entrar a ver tus equipos.
          </p>
          <Link to="/staff/login" className="mt-4 inline-block text-sm font-semibold text-navy underline">
            Entrar con mi cuenta
          </Link>
          <div className="mt-4 text-left">
            <EnlaceGuiaEntrenador texto="Mira desde ya cómo es la inscripción" />
          </div>
        </Card>
      ) : (
        <>
          <EnlaceGuiaEntrenador />
          <ol className="grid gap-2 sm:grid-cols-3">
            {pasos(reglas.min_jugadores).map(([titulo, texto], i) => (
              <li key={titulo} className="flex gap-3 rounded-xl bg-white p-3 shadow-card sm:flex-col sm:gap-1">
                <span className="heading flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-lg text-navy">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-navy">{titulo}</span>
                  <span className="block text-xs text-navy/60">{texto}</span>
                </span>
              </li>
            ))}
          </ol>

          <Card className="p-5 sm:p-6">
            <Registro />
          </Card>

          <p className="text-center text-sm text-navy/70">
            ¿Ya tienes cuenta?{" "}
            <Link to="/staff/login" className="font-semibold text-navy underline">
              Entra aquí
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
