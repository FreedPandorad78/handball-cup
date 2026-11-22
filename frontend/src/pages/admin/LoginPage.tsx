import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../api/client";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { LOGO_MHC } from "../../lib/marca";
import { destinoTrasLogin } from "../../lib/roles";

interface LocationState {
  from?: { pathname: string };
}

export function LoginPage() {
  const { login, isAuthenticated, role, initializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as LocationState)?.from?.pathname;

  // Ya autenticado: redirige según rol.
  if (!initializing && isAuthenticated) {
    return <Navigate to={destinoTrasLogin(role, from)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const rol = await login(username.trim(), password);
      navigate(destinoTrasLogin(rol, from), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={LOGO_MHC} alt="Medellín Handball Cup" className="h-16 w-auto" />
          <h1 className="heading mt-3 text-3xl text-cream">Ingreso staff</h1>
          <p className="text-sm text-cream/60">
            Organización, planilleros y entrenadores · Medellín Handball Cup
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl bg-cream p-6 shadow-xl"
        >
          {error && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {error}
            </div>
          )}
          <Input
            label="Usuario o correo"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
          <Input
            label="Contraseña"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <Button type="submit" loading={submitting} className="w-full">
            Ingresar
          </Button>
          <p className="text-center text-sm text-navy/70">
            ¿Eres entrenador y no tienes cuenta?{" "}
            <Link to="/inscripcion" className="font-semibold text-navy underline">
              Inscribe tu equipo
            </Link>
          </p>
          <Link
            to="/"
            className="block text-center text-xs text-navy/60 hover:text-gold-dark"
          >
            ← Volver al sitio público
          </Link>
        </form>
      </div>
    </div>
  );
}
