"use client";

import React, { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export function Toast({
  error,
  notice,
  onClearError,
  onClearNotice,
}: {
  error: string;
  notice: string;
  onClearError: () => void;
  onClearNotice: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(onClearNotice, 4500);
    return () => clearTimeout(t);
  }, [notice, onClearNotice]);

  if (!error && !notice) return null;

  return (
    <div className="fixed right-5 bottom-5 z-60 flex max-w-md flex-col gap-2.5" aria-live="polite">
      {error && (
        <div
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 shadow-lg dark:border-red-900/60 dark:bg-red-950/90 dark:text-red-200"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Dismiss error"
            className="rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {notice && (
        <div
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-lg dark:border-emerald-900/60 dark:bg-emerald-950/90 dark:text-emerald-200"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{notice}</span>
          <button
            type="button"
            onClick={onClearNotice}
            aria-label="Dismiss notice"
            className="rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
