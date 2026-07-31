import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authApi } from "../api/authApi";
import { TOKEN_KEY } from "../api/client";

export interface AuthContextValue {
  token: string | null;
  username: string | null;
  isAuthenticated: boolean;
  initializing: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_KEY),
  );
  const [username, setUsername] = useState<string | null>(null);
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
        if (active) setUsername(me.identity);
      } catch {
        if (active) {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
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

  const login = useCallback(async (user: string, password: string) => {
    const { access_token } = await authApi.login(user, password);
    localStorage.setItem(TOKEN_KEY, access_token);
    setToken(access_token);
    const me = await authApi.me();
    setUsername(me.identity);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUsername(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      username,
      isAuthenticated: Boolean(token),
      initializing,
      login,
      logout,
    }),
    [token, username, initializing, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
