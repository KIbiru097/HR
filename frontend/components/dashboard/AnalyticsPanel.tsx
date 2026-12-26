"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { Statistics } from "@/app/types";

export interface ScoreBucket {
  range: string;
  count: number;
  color: string;
}

export function AnalyticsPanel({
  statistics,
  scoreBuckets,
  loadingScores = false,
}: {
  statistics: Statistics | null;
  scoreBuckets: ScoreBucket[];
  loadingScores?: boolean;
}) {
  const pipelineData = Object.entries(statistics?.status_distribution ?? {})
    .filter(([, count]) => count > 0)
    .map(([status, count]) => ({
      stage: status.replaceAll("_", " "),
      count,
    }));

  const hasScores = scoreBuckets.some((b) => b.count > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg font-semibold">Recruitment Pipeline</CardTitle>
          <CardDescription>Live application count across workflow stages.</CardDescription>
        </CardHeader>
        <CardContent>
          {pipelineData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipelineData} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="stage"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Applications" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No active applications yet"
              description="Pipeline analytics will populate automatically once applicants apply to vacancies."
              className="py-10"
            />
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg font-semibold">Match Score Distribution</CardTitle>
          <CardDescription>Prolog matching score bands across evaluated/ranked candidates.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingScores ? (
            <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              Computing Prolog score distribution…
            </div>
          ) : hasScores ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreBuckets} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="range"
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Candidates" radius={[6, 6, 0, 0]}>
                    {scoreBuckets.map((entry) => (
                      <Cell key={entry.range} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No evaluated candidates in view"
              description="Evaluate candidates or run vacancy rankings to view real Prolog score distributions."
              className="py-10"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
