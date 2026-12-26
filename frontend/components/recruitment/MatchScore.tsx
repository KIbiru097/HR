"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import { AnimatedCircularProgressBar } from "@/components/magicui/animated-circular-progress-bar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";

export function MatchScore({
  score,
  mandatoryStatus,
  explanation,
  humanReviewRequired = true,
}: {
  score: number;
  mandatoryStatus: string;
  explanation: string;
  humanReviewRequired?: boolean;
}) {
  const gaugeColor =
    mandatoryStatus === "unmet"
      ? "#dc2626"
      : mandatoryStatus === "review_required"
      ? "#d97706"
      : "#16a34a";

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-border bg-gradient-to-br from-card via-card to-muted/40 p-5 shadow-2xs sm:flex-row sm:items-center">
      <div className="flex shrink-0 flex-col items-center rounded-xl border border-border/80 bg-background/70 px-5 py-4">
        <AnimatedCircularProgressBar
          value={score}
          gaugePrimaryColor={gaugeColor}
          gaugeSecondaryColor="var(--border)"
          className="size-28 text-xl"
        />
        <span className="mt-2 text-xs font-semibold tracking-wide text-muted-foreground">Overall Match Score</span>
      </div>

      <div className="flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Mandatory Status:
          </span>
          <StatusBadge status={mandatoryStatus} />
          {humanReviewRequired && (
            <Badge variant="info">
              <ShieldAlert className="size-3" />
              Human decision required
            </Badge>
          )}
        </div>

        <p className="text-sm leading-relaxed text-foreground">{explanation}</p>

        {mandatoryStatus === "review_required" && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Unverified evidence is kept distinct from confirmed missing qualifications until HR completes verification.
          </p>
        )}
      </div>
    </div>
  );
}
