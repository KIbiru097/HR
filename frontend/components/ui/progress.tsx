"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Progress({
  value = 0,
  indicatorClassName,
  className,
  label,
}: {
  value?: number;
  indicatorClassName?: string;
  className?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800", className)}
    >
      <div
        className={cn(
          "h-full rounded-full bg-primary transition-all duration-500 ease-out motion-reduce:transition-none",
          indicatorClassName
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
