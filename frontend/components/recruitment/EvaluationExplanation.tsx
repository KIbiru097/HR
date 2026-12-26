"use client";

import React from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RequirementDetail, RuleTraceEntry } from "@/app/types";

export function EvaluationExplanation({
  ruleTrace,
  requirementDetails,
}: {
  ruleTrace: RuleTraceEntry[];
  requirementDetails: RequirementDetail[];
}) {
  const matched = requirementDetails.filter((d) => d.status === "matched");
  const unverified = requirementDetails.filter((d) => d.status === "unverified");
  const missing = requirementDetails.filter((d) => d.status === "missing");

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {ruleTrace.map((entry) => (
          <div key={entry.criterion} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold capitalize text-foreground">{entry.criterion}</span>
              <StatusBadge status={entry.status} />
            </div>
            <Progress
              value={entry.applicable ? entry.criterion_score : 0}
              label={`${entry.criterion} score`}
              indicatorClassName={
                !entry.applicable
                  ? "bg-slate-400"
                  : entry.status === "matched"
                  ? "bg-emerald-600"
                  : entry.status === "missing"
                  ? "bg-red-600"
                  : "bg-primary"
              }
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>{entry.applicable ? `${entry.criterion_score.toFixed(1)} / 100` : "Not applicable"}</span>
              <span>
                Weight {entry.configured_weight}% →{" "}
                {entry.applicable ? `${entry.normalized_weight.toFixed(1)}%` : "0%"} (+
                {entry.weighted_contribution.toFixed(2)})
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{entry.evidence_summary}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="size-4" />
            Satisfied ({matched.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {matched.length ? (
              matched.map((d, i) => (
                <Badge key={i} variant="success">
                  {d.category}: {String(d.value)}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">None</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/30">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Clock className="size-4" />
            Unverified ({unverified.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unverified.length ? (
              unverified.map((d, i) => (
                <Badge key={i} variant="warning">
                  {d.category}: {String(d.value)}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">None</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-red-200/80 bg-red-50/60 p-3.5 dark:border-red-900/50 dark:bg-red-950/30">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-red-800 dark:text-red-300">
            <XCircle className="size-4" />
            Missing ({missing.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missing.length ? (
              missing.map((d, i) => (
                <Badge key={i} variant="destructive">
                  {d.category}: {String(d.value)}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">None</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
