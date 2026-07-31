import { useEffect } from "react";

export type AlertTone = "success" | "error";

export interface AlertState {
  tone: AlertTone;
  message: string;
}

const TONES: Record<AlertTone, string> = {
  success: "bg-green-50 border-green-200 text-green-800",
  error: "bg-red-50 border-red-200 text-red-700",
};

export function Alert({
  alert,
  onDismiss,
}: {
  alert: AlertState | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (alert?.tone === "success") {
      const t = setTimeout(onDismiss, 3500);
      return () => clearTimeout(t);
    }
  }, [alert, onDismiss]);

  if (!alert) return null;

  return (
    <div
      className={`mb-4 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${TONES[alert.tone]}`}
      role="status"
    >
      <span>{alert.message}</span>
      <button onClick={onDismiss} aria-label="Cerrar aviso" className="font-bold">
        ×
      </button>
    </div>
  );
}
