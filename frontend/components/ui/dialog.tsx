"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function Dialog({
  title,
  eyebrow,
  subtitle,
  onClose,
  wide = false,
  headerExtra,
  children,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleId = React.useId();
  const dialogRef = React.useRef<HTMLElement>(null);
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;

  React.useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = dialog?.querySelectorAll<HTMLElement>(focusableSelector);
    (focusables?.[0] ?? dialog)?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;

      const elements = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector));
      if (elements.length === 0) {
        e.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = elements[0];
      const last = elements[elements.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <section
        className={cn(
          "relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl",
          wide ? "max-w-3xl" : "max-w-lg"
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="min-w-0">
            {eyebrow && (
              <div className="mb-1 text-[11px] font-semibold tracking-wider text-primary uppercase">
                {eyebrow}
              </div>
            )}
            <h2 id={titleId} className="truncate text-lg font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <Button variant="outline" size="icon" onClick={onClose} aria-label={`Close ${title}`}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </section>
    </div>
  );
}
