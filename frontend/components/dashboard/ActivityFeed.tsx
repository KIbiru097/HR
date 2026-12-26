"use client";

import React from "react";
import { ArrowRight, ClipboardList, Sparkles } from "lucide-react";
import { BlurFade } from "@/components/magicui/blur-fade";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Application } from "@/app/types";

export interface EvaluationSummaryItem {
  applicantId: number;
  applicantName: string;
  vacancyTitle: string;
  score: number;
  mandatoryStatus: string;
  onInspect: () => void;
}

export function ActivityFeed({
  applications,
  recentEvaluations,
  anonymized = false,
  onViewApplications,
  onViewCandidates,
}: {
  applications: Application[];
  recentEvaluations: EvaluationSummaryItem[];
  anonymized?: boolean;
  onViewApplications: () => void;
  onViewCandidates: () => void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <BlurFade delay={0.04} className="lg:col-span-6">
        <Card className="h-full">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-lg font-semibold">Recent Applications</CardTitle>
              <CardDescription>Latest candidate submissions awaiting review.</CardDescription>
            </div>
            <Button variant="link" size="sm" onClick={onViewApplications}>
              View all <ArrowRight className="size-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            {applications.length > 0 ? (
              <div className="divide-y divide-border">
                {applications.slice(0, 5).map((app) => (
                  <div key={app.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {anonymized ? `Candidate #${app.applicant_id}` : app.applicant_name}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {app.vacancy_title} · {new Date(app.submitted_at).toLocaleDateString()}
                      </div>
                    </div>
                    <StatusBadge status={app.status} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="No recent applications"
                description="Submitted applications will appear here in real time."
                className="py-8"
              />
            )}
          </CardContent>
        </Card>
      </BlurFade>

      <BlurFade delay={0.08} className="lg:col-span-6">
        <Card className="h-full">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-lg font-semibold">Recent Evaluation Results</CardTitle>
              <CardDescription>Latest Prolog assessments from active rankings and evaluations.</CardDescription>
            </div>
            <Button variant="link" size="sm" onClick={onViewCandidates}>
              Evaluate <ArrowRight className="size-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            {recentEvaluations.length > 0 ? (
              <div className="divide-y divide-border">
                {recentEvaluations.slice(0, 5).map((item) => (
                  <div
                    key={`${item.applicantId}-${item.vacancyTitle}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">{item.applicantName}</div>
                      <div className="truncate text-xs text-muted-foreground">{item.vacancyTitle}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {item.score.toFixed(1)}%
                      </span>
                      <StatusBadge status={item.mandatoryStatus} />
                      <Button variant="outline" size="sm" onClick={item.onInspect}>
                        Inspect
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Sparkles}
                title="No evaluations loaded yet"
                description="Run Prolog evaluation on candidates or submit an application to populate evaluation results."
                className="py-8"
              />
            )}
          </CardContent>
        </Card>
      </BlurFade>
    </div>
  );
}
