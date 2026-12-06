"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Icon } from "./Icon";

type Toast = { id: number; title: string; message?: string; tone?: "success" | "warning" | "info" };
const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

const TONE_ICON = { success: "check-circle", warning: "alert-triangle", info: "info-circle" } as const;
const TONE_COLOR = { success: undefined, warning: "var(--warning)", info: "var(--accent)" } as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all, { ...t, id }]);
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => {
          const tone = t.tone ?? "success";
          return (
            <div key={t.id} className="toast" role="status">
              <span style={{ color: TONE_COLOR[tone] }}>
                <Icon name={TONE_ICON[tone]} />
              </span>
              <span style={{ minWidth: 0 }}>
                <strong>{t.title}</strong>
                {t.message && <span style={{ display: "block" }}>{t.message}</span>}
              </span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
