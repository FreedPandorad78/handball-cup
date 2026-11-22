import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authApi, type Rol } from "../api/authApi";
import { EVENTO_SESION_CAIDA, TOKEN_KEY } from "../api/client";
import { puedeGestionar } from "../lib/roles";

export interface AuthContextValue {
  token: string | null;
  username: string | null;
  role: Rol | null;
  isAuthenticated: boolean;
  /** Solo el ADMIN: maneja cuentas y reabre actas. */
  isAdmin: boolean;
  /** ADMIN u ORGANIZADOR: entra al panel de gestión del torneo. */
  puedeGestionar: boolean;
  initializing: boolean;
  /** Devuelve el rol autenticado (para redirigir según corresponda). */
  login: (username: string, password: string) => Promise<Rol>;
  /** Abre la sesión con un token ya emitido (el registro del entrenador). */
  entrarConToken: (token: string) => Promise<Rol>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_KEY),
  );
  const [username, setUsername] = useState<string | null>(null);
  const [role, setRole] = useState<Rol | null>(null);
  const [initializing, setInitializing] = useState(true);

  // Al cargar, valida el token guardado contra /protected/me.
  useEffect(() => {
    let active = true;
    async function verify() {
      if (!token) {
        setInitializing(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (active) {
          setUsername(me.identity);
          setRole(me.role);
        }
      } catch {
        if (active) {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setRole(null);
        }
      } finally {
        if (active) setInitializing(false);
      }
    }
    verify();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entrarConToken = useCallback(async (nuevo: string) => {
    localStorage.setItem(TOKEN_KEY, nuevo);
    setToken(nuevo);
    const me = await authApi.me();
    setUsername(me.identity);
    setRole(me.role);
    return me.role;
  }, []);

  const login = useCallback(
    async (user: string, password: string) => {
      const res = await authApi.login(user, password);
      return entrarConToken(res.access_token);
    },
    [entrarConToken],
  );

  // El backend puede invalidar la sesión en cualquier momento (token vencido,
  // planillero desactivado). Cuando pasa, se cierra sesión acá para que la
  // ruta protegida redirija al login en vez de dejar un panel que no funciona.
  useEffect(() => {
    const alCaer = () => {
      setToken(null);
      setUsername(null);
      setRole(null);
    };
    window.addEventListener(EVENTO_SESION_CAIDA, alCaer);
    return () => window.removeEventListener(EVENTO_SESION_CAIDA, alCaer);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUsername(null);
    setRole(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      username,
      role,
      isAuthenticated: Boolean(token),
      isAdmin: role === "ADMIN",
      puedeGestionar: puedeGestionar(role),
      initializing,
      login,
      entrarConToken,
      logout,
    }),
    [token, username, role, initializing, login, entrarConToken, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
