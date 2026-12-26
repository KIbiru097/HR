"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function Drawer({
  open,
  title,
  eyebrow,
  subtitle,
  side = "right",
  wide = false,
  onClose,
  headerExtra,
  children,
}: {
  open: boolean;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  side?: "left" | "right";
  wide?: boolean;
  onClose: () => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-slate-950/55 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <section
        className={cn(
          "relative flex h-full w-full flex-col border-border bg-card text-card-foreground shadow-2xl transition-transform duration-200 motion-reduce:transition-none",
          side === "right" ? "ml-auto border-l" : "mr-auto border-r max-w-xs",
          side === "right" && (wide ? "max-w-2xl" : "max-w-lg")
        )}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="min-w-0">
            {eyebrow && (
              <div className="mb-1 text-[11px] font-semibold tracking-wider text-primary uppercase">
                {eyebrow}
              </div>
            )}
            <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <Button variant="outline" size="icon" onClick={onClose} aria-label={`Close ${title}`}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </section>
    </div>
  );
}
