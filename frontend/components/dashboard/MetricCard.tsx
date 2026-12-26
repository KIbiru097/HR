"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  description,
  icon: Icon,
  badge,
  actionLabel,
  onAction,
  className,
}: {
  label: string;
  value: number;
  description: string;
  icon: React.ElementType;
  badge?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group flex flex-col justify-between rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xs transition-colors hover:border-primary/40",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-accent text-accent-foreground">
          <Icon className="size-5 text-primary" aria-hidden="true" />
        </div>
        {badge}
      </div>

      <div className="mt-4">
        <div className="text-[30px] leading-tight font-semibold tracking-tight text-foreground tabular-nums sm:text-[34px]">
          <NumberTicker value={value} />
        </div>
        <div className="mt-1 text-sm font-semibold text-foreground">{label}</div>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>

      {actionLabel && onAction && (
        <div className="mt-4 border-t border-border/70 pt-3">
          <Button variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-xs text-primary" onClick={onAction}>
            {actionLabel}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Button>
        </div>
      )}
    </div>
  );
}
