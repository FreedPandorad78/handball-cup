import { useEffect, useState } from "react";

/**
 * `true` mientras el navegador se cree conectado.
 *
 * Es una pista, no una certeza: el celular puede estar prendido del wifi del
 * coliseo y aun así no llegar al servidor. Sirve para avisar rápido y para
 * disparar un reintento apenas vuelve la señal; quien decide de verdad si un
 * envío salió es la respuesta del backend.
 */
export function useConexion(): boolean {
  const [enLinea, setEnLinea] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const conectado = () => setEnLinea(true);
    const desconectado = () => setEnLinea(false);
    window.addEventListener("online", conectado);
    window.addEventListener("offline", desconectado);
    return () => {
      window.removeEventListener("online", conectado);
      window.removeEventListener("offline", desconectado);
    };
  }, []);

  return enLinea;
}
