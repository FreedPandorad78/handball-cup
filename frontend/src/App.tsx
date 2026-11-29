import { AuthProvider } from "./context/AuthContext";
import { SitioProvider } from "./context/SitioContext";
import { AppRouter } from "./router/AppRouter";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";

export default function App() {
  return (
    // Respaldo de último recurso: cubre lo que se rompa por fuera de las rutas
    // (el propio router, el AuthProvider). Dentro de cada layout hay otro
    // boundary por ruta, que se rearma al navegar.
    <ErrorBoundary>
      <AuthProvider>
        <SitioProvider>
          <AppRouter />
        </SitioProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
