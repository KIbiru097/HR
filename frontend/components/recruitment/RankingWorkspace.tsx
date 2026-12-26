"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpDown, ArrowUpRight, Download, Eye, EyeOff, FileSpreadsheet, ListOrdered } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ComparisonResult, Ranking, Vacancy, downloadWithAuth } from "@/app/types";
import { VacancySelector } from "./VacancySelector";

type SortKey = "rank" | "name" | "score" | "status";

export function RankingWorkspace({
  vacancies,
  selectedVacancy,
  ranking,
  comparison,
  anonymized,
  busyKey,
  onSelectVacancy,
  onLoadRanking,
  onToggleAnonymize,
  onClearComparison,
  onViewCandidate,
  onError,
}: {
  vacancies: Vacancy[];
  selectedVacancy: string;
  ranking: Ranking[];
  comparison: ComparisonResult[];
  anonymized: boolean;
  busyKey: string | null;
  onSelectVacancy: (id: string) => void;
  onLoadRanking: () => void;
  onToggleAnonymize: () => void;
  onClearComparison: () => void;
  onViewCandidate: (applicantId: number) => void;
  onError: (msg: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "rank", dir: "asc" });

  const sorted = useMemo(() => {
    const copy = [...ranking];
    const mul = sort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      if (sort.key === "rank") return (a.rank - b.rank) * mul;
      if (sort.key === "score") return (a.score - b.score) * mul;
      if (sort.key === "status") {
        return a.mandatory_requirements_status.localeCompare(b.mandatory_requirements_status) * mul;
      }
      const na = anonymized ? `Candidate #${a.applicant_id}` : a.applicant_name;
      const nb = anonymized ? `Candidate #${b.applicant_id}` : b.applicant_name;
      return na.localeCompare(nb) * mul;
    });
    return copy;
  }, [ranking, sort, anonymized]);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "score" ? "desc" : "asc" }
    );
  }

  const activeTitle = vacancies.find((v) => String(v.id) === selectedVacancy)?.title ?? "Selected vacancy";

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
            <Button disabled={!selectedVacancy || busyKey === "ranking"} onClick={onLoadRanking}>
              {busyKey === "ranking" ? "Ranking…" : "Run Prolog Ranking"}
            </Button>
            <Button
              variant={anonymized ? "default" : "outline"}
              size="sm"
              aria-pressed={anonymized}
              onClick={onToggleAnonymize}
            >
              {anonymized ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              {anonymized ? "Anonymized" : "Anonymize"}
            </Button>
          </>
        }
        right={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedVacancy}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/vacancies/${selectedVacancy}?format=csv`,
                  `vacancy_${selectedVacancy}.csv`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <FileSpreadsheet className="size-3.5" />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedVacancy}
              onClick={() =>
                downloadWithAuth(
                  `/api/reports/vacancies/${selectedVacancy}?format=pdf`,
                  `vacancy_${selectedVacancy}.pdf`
                ).catch((e: Error) => onError(e.message))
              }
            >
              <Download className="size-3.5" />
              PDF
            </Button>
          </>
        }
      />

      {ranking.length > 0 ? (
        <DataTable
          maxHeightClass="max-h-[580px]"
          footer={
            <>
              <span>
                Ranked {ranking.length} applicant(s) for <strong>{activeTitle}</strong>
              </span>
              <span>Equal scores tie-break deterministically by ascending applicant ID · Decision support only</span>
            </>
          }
        >
          <TableHeader sticky>
            <TableRow>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("rank")}
                  className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                >
                  Rank <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                >
                  Candidate <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("score")}
                  className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                >
                  Match Score <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>Satisfied</TableHead>
              <TableHead>Missing Mandatory</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("status")}
                  className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                >
                  Review Status <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {sorted.map((row) => {
              const label = anonymized ? `Candidate #${row.applicant_id}` : row.applicant_name;
              const details = row.requirement_details ?? [];
              const satisfiedCount = details.filter((d) => d.status === "matched").length;
              const missingMandatory = details.filter((d) => d.mandatory && d.status === "missing");
              return (
                <TableRow key={row.applicant_id}>
                  <TableCell>
                    <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-muted text-xs font-semibold tabular-nums">
                      #{row.rank}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold text-foreground">{label}</div>
                    <div className="text-xs text-muted-foreground capitalize">
                      App stage: {row.application_status.replaceAll("_", " ")}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span className="w-12 font-semibold tabular-nums">{row.score.toFixed(1)}%</span>
                      <Progress value={row.score} className="h-2 w-28" label={`Score for ${label}`} />
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {details.length > 0 ? `${satisfiedCount} / ${details.length}` : "—"}
                  </TableCell>
                  <TableCell>
                    {missingMandatory.length > 0 ? (
                      <span className="text-xs font-medium text-red-700 dark:text-red-300">
                        {missingMandatory.map((d) => String(d.value)).join(", ")}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">None confirmed</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={row.mandatory_requirements_status} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => onViewCandidate(row.applicant_id)}>
                      View candidate
                      <ArrowUpRight className="size-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </DataTable>
      ) : (
        <Card>
          <EmptyState
            icon={ListOrdered}
            title="No vacancy ranking loaded"
            description="Choose a vacancy above and click Run Prolog Ranking to evaluate and rank all applicants for that role."
            action={
              <Button disabled={!selectedVacancy || busyKey === "ranking"} onClick={onLoadRanking}>
                Run Prolog Ranking
              </Button>
            }
          />
        </Card>
      )}

      {comparison.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Side-by-Side Candidate Comparison — {activeTitle}</CardTitle>
              <CardDescription>Prolog criterion breakdown across selected applicants.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={onClearComparison}>
              Clear comparison
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {comparison.map((item) => {
              const label = anonymized ? `Candidate #${item.applicant_id}` : item.applicant_name;
              return (
                <div key={item.applicant_id} className="rounded-xl border border-border bg-muted/30 p-4 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-semibold text-foreground">{label}</div>
                      <div className="mt-1">
                        <StatusBadge status={item.mandatory_requirements_status} />
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold tabular-nums text-primary">
                        {item.overall_score.toFixed(1)}%
                      </div>
                      <div className="text-[11px] text-muted-foreground">Match score</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {(item.rule_trace ?? []).map((t) => (
                      <div key={t.criterion} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="capitalize text-muted-foreground">{t.criterion}</span>
                          <span className="font-medium tabular-nums">
                            {t.applicable ? `${t.criterion_score.toFixed(0)}% (+${t.weighted_contribution.toFixed(1)})` : "N/A"}
                          </span>
                        </div>
                        <Progress value={t.applicable ? t.criterion_score : 0} className="h-1.5" />
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-3">{item.explanation}</p>

                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => onViewCandidate(item.applicant_id)}
                  >
                    Open candidate evaluation
                    <ArrowUpRight className="size-3.5" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
