"use client";

import * as React from "react"
import { X, CheckCircle2, AlertTriangle, AlertCircle, Info } from "lucide-react"
import { cn } from "../lib/utils"

export interface BannerProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "success" | "error" | "warning" | "info" | "default";
  title?: string;
  onClose?: () => void;
}

export function Banner({
  variant = "default",
  title,
  onClose,
  className,
  children,
  ...props
}: BannerProps) {
  const Icon = {
    success: CheckCircle2,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
    default: Info,
  }[variant];

  return (
    <div
      className={cn(
        "relative flex w-full gap-3 rounded-xl border p-4 text-xs font-medium backdrop-blur-md transition-all duration-200 select-none",
        variant === "success" && "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
        variant === "error" && "bg-destructive/10 border-destructive/25 text-destructive",
        variant === "warning" && "bg-amber-500/10 border-amber-500/25 text-amber-400",
        variant === "info" && "bg-cyan-500/10 border-cyan-500/25 text-cyan-400",
        variant === "default" && "bg-primary/10 border-primary/25 text-primary",
        className
      )}
      role="alert"
      {...props}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" />
      <div className="flex-1 space-y-1 text-left">
        {title && <h5 className="font-bold uppercase tracking-wider">{title}</h5>}
        <div className="opacity-90">{children}</div>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          className="absolute right-3 top-3 rounded-lg p-1 hover:bg-white/10 transition-all cursor-pointer border-0 bg-transparent text-current"
        >
          <X className="h-3.5 w-3.5" />
          <span className="sr-only">Dismiss alert</span>
        </button>
      )}
    </div>
  );
}
