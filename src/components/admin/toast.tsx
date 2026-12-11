import React, { createContext, useCallback, useContext, useState } from "react";

type ToastTone = "default" | "error";
interface Toast {
  id: number;
  message: React.ReactNode;
  tone: ToastTone;
}

const ToastContext = createContext<
  (message: React.ReactNode, tone?: ToastTone) => void
>(() => undefined);

/** Small transient confirmations ("Invite link copied") for admin pages. */
export const ToastProvider: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: React.ReactNode, tone?: ToastTone) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone: tone ?? "default" }]);
    setTimeout(
      () => setToasts((t) => t.filter((toast) => toast.id !== id)),
      tone === "error" ? 6000 : 2600
    );
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto max-w-md rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg ${
              t.tone === "error" ? "bg-incorrect text-white" : "bg-ink text-white"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
