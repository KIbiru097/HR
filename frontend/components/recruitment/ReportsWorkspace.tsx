"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, BarChart3, Download, FileSpreadsheet, RefreshCw } from "lucide-react";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/input";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Applicant,
  Application,
  Ranking,
  Statistics,
  Vacancy,
  downloadWithAuth,
} from "@/app/types";
import { VacancySelector } from "./VacancySelector";

const SCORE_BAND_COLORS = ["#dc2626", "#d97706", "#3559e0", "#059669"];

export function ReportsWorkspace({
  statistics,
  vacancies,
  applicants,
  applications,
  rankingsByVacancy,
  selectedVacancy,
  loadingRankings,
  anonymized,
  onSelectVacancy,
  onRefreshRankings,
  onInspectCandidate,
  onError,
}: {
  statistics: Statistics | null;
  vacancies: Vacancy[];
  applicants: Applicant[];
  applications: Application[];
  rankingsByVacancy: Record<number, Ranking[]>;
  selectedVacancy: string;
  loadingRankings: boolean;
  anonymized: boolean;
  onSelectVacancy: (id: string) => void;
  onRefreshRankings: () => void;
  onInspectCandidate: (applicantId: number, vacancyId: number) => void;
  onError: (msg: string) => void;
}) {
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [selectedApplicantId, setSelectedApplicantId] = useState<string>(() =>
    applicants[0] ? String(applicants[0].id) : ""
  );

  // Determine which ranking rows feed the score & qualification gap charts
  const activeRankRows = useMemo(() => {
    if (scope === "selected" && selectedVacancy) {
      return (rankingsByVacancy[Number(selectedVacancy)] ?? []).map((row) => ({
        ...row,
        vacancyId: Number(selectedVacancy),
        vacancyTitle: vacancies.find((v) => v.id === Number(selectedVacancy))?.title ?? `Vacancy #${selectedVacancy}`,
      }));
    }
    return Object.entries(rankingsByVacancy).flatMap(([vid, rows]) => {
      const title = vacancies.find((v) => v.id === Number(vid))?.title ?? `Vacancy #${vid}`;
      return rows.map((row) => ({
        ...row,
        vacancyId: Number(vid),
        vacancyTitle: title,
      }));
    });
  }, [scope, selectedVacancy, rankingsByVacancy, vacancies]);

  // 1. Applicant education distribution
  const educationDistribution = useMemo(() => {
    const counts: Record<string, number> = {
      phd: 0,
      master: 0,
      bachelor: 0,
      diploma: 0,
      unknown: 0,
    };
    applicants.forEach((a) => {
      const key = (a.education_level || "unknown").toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([level, count]) => ({
        level: level.charAt(0).toUpperCase() + level.slice(1),
        count,
      }));
  }, [applicants]);

  // 2. Application status breakdown
  const pipelineData = useMemo(
    () =>
      Object.entries(statistics?.status_distribution ?? {})
        .filter(([, count]) => count > 0)
        .map(([stage, count]) => ({
          stage: stage.replaceAll("_", " "),
          count,
        })),
    [statistics]
  );

  // 3. Vacancy performance chart (applications & advanced candidates)
  const vacancyPerformance = useMemo(
    () =>
      vacancies.map((v) => {
        const apps = applications.filter((a) => a.vacancy_id === v.id);
        const advanced = apps.filter((a) =>
          ["shortlisted", "interview_scheduled", "interview_completed", "offer_made", "hired"].includes(a.status)
        ).length;
        return {
          name: v.title.length > 20 ? `${v.title.slice(0, 18)}…` : v.title,
          applications: apps.length,
          advanced,
        };
      }),
    [vacancies, applications]
  );

  // 4. Score distribution
  const scoreDistribution = useMemo(() => {
    const buckets = [
      { range: "0–39%", count: 0, color: SCORE_BAND_COLORS[0] },
      { range: "40–59%", count: 0, color: SCORE_BAND_COLORS[1] },
      { range: "60–79%", count: 0, color: SCORE_BAND_COLORS[2] },
      { range: "80–100%", count: 0, color: SCORE_BAND_COLORS[3] },
    ];
    activeRankRows.forEach((row) => {
      if (row.score < 40) buckets[0].count += 1;
      else if (row.score < 60) buckets[1].count += 1;
      else if (row.score < 80) buckets[2].count += 1;
      else buckets[3].count += 1;
    });
    return buckets;
  }, [activeRankRows]);

  // 5. Qualification gaps aggregated strictly from real requirement_details
  const qualificationGaps = useMemo(() => {
    const map = new Map<string, { label: string; missing: number; unverified: number }>();
    activeRankRows.forEach((row) => {
      (row.requirement_details ?? []).forEach((req) => {
        const st = req.status.toLowerCase();
        if (st !== "missing" && st !== "unverified" && st !== "review_required") return;
        const key = `${req.category}:${req.value}`;
        const existing = map.get(key) ?? {
          label: `${req.category}: ${String(req.value)}`,
          missing: 0,
          unverified: 0,
        };
        if (st === "missing") existing.missing += 1;
        else existing.unverified += 1;
        map.set(key, existing);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.missing + b.unverified - (a.missing + a.unverified))
      .slice(0, 8);
  }, [activeRankRows]);

  const effectiveApplicantId = selectedApplicantId || (applicants[0] ? String(applicants[0].id) : "");

  return (
    <div className="space-y-6">
      <FilterBar
        left={
          <>
            <VacancySelector
              vacancies={vacancies}
              value={selectedVacancy}
              onChange={onSelectVacancy}
              className="w-60"
            />
            <Select
              aria-label="Analytics scope"
              className="w-48"
              value={scope}
              onChange={(e) => setScope(e.target.value as "all" | "selected")}
            >
              <option value="all">All active vacancies</option>
              <option value="selected">Selected vacancy only</option>
            </Select>
            <Button variant="outline" size="sm" onClick={onRefreshRankings} disabled={loadingRankings}>
              <RefreshCw className={loadingRankings ? "size-3.5 animate-spin" : "size-3.5"} />
              {loadingRankings ? "Refreshing…" : "Refresh analytics"}
            </Button>
          </>
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedVacancy}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/vacancies/${selectedVacancy}?format=csv`,
                  `vacancy-${selectedVacancy}-report.csv`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <FileSpreadsheet className="size-3.5" />
              Vacancy CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedVacancy}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/vacancies/${selectedVacancy}?format=pdf`,
                  `vacancy-${selectedVacancy}-report.pdf`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <Download className="size-3.5" />
              Vacancy PDF
            </Button>
          </div>
        }
      />

      {/* Recruitment Summary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Total Applicants", value: statistics?.total_applicants ?? applicants.length },
          { label: "Active Vacancies", value: statistics?.active_vacancies ?? vacancies.length },
          { label: "Total Applications", value: statistics?.total_applications ?? applications.length },
          { label: "Evaluated Candidates", value: statistics?.evaluated_applicants ?? 0 },
          { label: "Pending Review", value: statistics?.pending_applications ?? 0 },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-2xs"
          >
            <div className="text-xs font-medium text-muted-foreground">{kpi.label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              <NumberTicker value={kpi.value} />
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row 1: Vacancy Performance & Score Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold">Vacancy Performance</CardTitle>
            <CardDescription>Total applications vs advanced/shortlisted pipeline per role.</CardDescription>
          </CardHeader>
          <CardContent>
            {vacancyPerformance.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={vacancyPerformance} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="name"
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
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="applications" name="Applications" fill="#3559e0" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="advanced" name="Shortlisted / Advanced" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState icon={BarChart3} title="No vacancies found" className="py-10" />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold">Matching Score Distribution</CardTitle>
            <CardDescription>Prolog weighted match score distribution across ranked applicants.</CardDescription>
          </CardHeader>
          <CardContent>
            {activeRankRows.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreDistribution} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="range"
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
                    <Bar dataKey="count" name="Candidates" radius={[6, 6, 0, 0]}>
                      {scoreDistribution.map((entry) => (
                        <Cell key={entry.range} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No ranking data yet"
                description="Click Refresh analytics or Run Prolog Ranking to compute real score bands."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Applicant Distribution & Qualification Gaps */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold">Applicant Distribution</CardTitle>
            <CardDescription>Candidate pool breakdown by highest education level and pipeline status.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {educationDistribution.length > 0 ? (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={educationDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="level"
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
                    <Bar dataKey="count" name="Applicants" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No applicants available.</p>
            )}

            {pipelineData.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                {pipelineData.map((p) => (
                  <div
                    key={p.stage}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs"
                  >
                    <span className="capitalize text-muted-foreground">{p.stage}:</span>
                    <strong className="tabular-nums text-foreground">{p.count}</strong>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-semibold">Qualification Gaps</CardTitle>
            <CardDescription>Most frequent missing or unverified requirements observed in Prolog evaluations.</CardDescription>
          </CardHeader>
          <CardContent>
            {qualificationGaps.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={qualificationGaps}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={135}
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
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="missing" stackId="gap" name="Missing" fill="#dc2626" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="unverified" stackId="gap" name="Unverified" fill="#d97706" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No qualification gaps recorded"
                description="All evaluated candidates matched requirements, or rankings have not been loaded yet."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Individual Applicant Report Export + Evaluation Results Table */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4 pb-3">
          <div>
            <CardTitle className="text-lg font-semibold">Evaluation Results & Exports</CardTitle>
            <CardDescription>
              Prolog assessment results from real vacancy evaluations, plus individual applicant CSV/PDF downloads.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Select applicant for export"
              className="w-56"
              value={effectiveApplicantId}
              onChange={(e) => setSelectedApplicantId(e.target.value)}
            >
              {applicants.map((a) => (
                <option key={a.id} value={a.id}>
                  {anonymized ? `Candidate #${a.id}` : a.full_name}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              size="sm"
              disabled={!effectiveApplicantId}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/applicants/${effectiveApplicantId}?format=csv`,
                  `applicant-${effectiveApplicantId}-report.csv`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <FileSpreadsheet className="size-3.5" />
              Applicant CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!effectiveApplicantId}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/applicants/${effectiveApplicantId}?format=pdf`,
                  `applicant-${effectiveApplicantId}-report.pdf`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <Download className="size-3.5" />
              Applicant PDF
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {activeRankRows.length > 0 ? (
            <DataTable maxHeightClass="max-h-[460px]">
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Candidate</TableHead>
                  <TableHead>Vacancy</TableHead>
                  <TableHead>Rank</TableHead>
                  <TableHead className="w-44">Match Score</TableHead>
                  <TableHead>Mandatory</TableHead>
                  <TableHead>Application Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeRankRows.slice(0, 50).map((row) => (
                  <TableRow key={`${row.vacancyId}-${row.applicant_id}`}>
                    <TableCell className="font-semibold">
                      {anonymized ? `Candidate #${row.applicant_id}` : row.applicant_name}
                    </TableCell>
                    <TableCell className="text-sm">{row.vacancyTitle}</TableCell>
                    <TableCell className="tabular-nums font-medium">#{row.rank}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={row.score} className="w-24" label={`${row.score.toFixed(1)}%`} />
                        <span className="text-xs font-semibold tabular-nums">{row.score.toFixed(1)}%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.mandatory_requirements_status} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.application_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onInspectCandidate(row.applicant_id, row.vacancyId)}
                      >
                        Inspect
                        <ArrowUpRight className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No evaluation results loaded"
              description="Run rankings for a vacancy or refresh analytics to inspect Prolog evaluation summaries."
              className="py-8"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
