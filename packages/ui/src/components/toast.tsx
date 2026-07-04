"use client";

import * as React from "react"
import { cn } from "../lib/utils"
import { X } from "lucide-react"

export interface ToastMessage {
  id: string;
  title?: string;
  description: string;
  variant?: "default" | "success" | "destructive" | "warning";
}

const ToastContext = React.createContext<{
  toast: (msg: Omit<ToastMessage, "id">) => void;
  toasts: ToastMessage[];
  dismiss: (id: string) => void;
}>({
  toast: () => {},
  toasts: [],
  dismiss: () => {}
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const toast = React.useCallback(({ title, description, variant = "default" }: Omit<ToastMessage, "id">) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, title, description, variant }]);
    
    // Auto dismiss after 4 seconds
    setTimeout(() => {
      dismiss(id);
    }, 4000);
  }, []);

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast, toasts, dismiss }}>
      {children}
      {/* Toast viewport */}
      <div className="fixed bottom-4 right-4 z-50 flex max-h-screen w-full flex-col-reverse p-4 md:max-w-[360px] gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-xl border p-4 shadow-lg transition-all duration-300 animate-in slide-in-from-bottom-5 md:slide-in-from-right-5 backdrop-blur-md",
              t.variant === "success" && "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
              t.variant === "destructive" && "bg-destructive/10 border-destructive/25 text-destructive",
              t.variant === "warning" && "bg-amber-500/10 border-amber-500/25 text-amber-400",
              t.variant === "default" && "bg-card/95 border-border/80 text-foreground"
            )}
          >
            <div className="grid gap-1 pr-6">
              {t.title && <div className="text-xs font-bold uppercase tracking-wider">{t.title}</div>}
              <div className="text-[11px] font-medium opacity-90">{t.description}</div>
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="absolute right-3 top-3 rounded-lg p-1 text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all cursor-pointer border-0 bg-transparent"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (context === undefined) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
