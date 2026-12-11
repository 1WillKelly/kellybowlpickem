import React, { useEffect, useState } from "react";

type ToastTone = "default" | "error";
interface Toast {
  id: number;
  message: React.ReactNode;
  tone: ToastTone;
}

// Module-level store so any admin component (including page components that
// render the layout themselves) can show a toast.
let toasts: Toast[] = [];
const listeners = new Set<(t: Toast[]) => void>();
const emit = () => listeners.forEach((l) => l(toasts));

/** Show a small transient confirmation ("Invite link copied"). */
export const toast = (
  message: React.ReactNode,
  tone: ToastTone = "default"
) => {
  const id = Date.now() + Math.random();
  toasts = [...toasts.slice(-2), { id, message, tone }];
  emit();
  setTimeout(
    () => {
      toasts = toasts.filter((t) => t.id !== id);
      emit();
    },
    tone === "error" ? 6000 : 2600
  );
};

export const useToast = () => toast;

/** Renders active toasts. Mount once (AdminLayout does). */
export const Toaster: React.FC = () => {
  const [items, setItems] = useState<Toast[]>(toasts);
  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4"
    >
      {items.map((t) => (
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
  );
};
