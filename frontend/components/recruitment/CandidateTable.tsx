"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Applicant, Application, Evaluation, Vacancy, downloadWithAuth } from "@/app/types";
import { VacancySelector } from "./VacancySelector";

type SortKey = "name" | "experience" | "score" | "verified";

export function CandidateTable({
  applicants,
  applications,
  vacancies,
  selectedVacancy,
  evaluations,
  anonymized,
  busyKey,
  searchQuery,
  onSearchChange,
  onSelectVacancy,
  onToggleAnonymize,
  onEvaluate,
  onOpenDrawer,
  onOpenEvaluationPage,
  onCompare,
  selectedForCompare,
  onToggleCompare,
  onError,
}: {
  applicants: Applicant[];
  applications: Application[];
  vacancies: Vacancy[];
  selectedVacancy: string;
  evaluations: Record<number, Evaluation>;
  anonymized: boolean;
  busyKey: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSelectVacancy: (val: string) => void;
  onToggleAnonymize: () => void;
  onEvaluate: (applicantId: number) => void;
  onOpenDrawer: (applicantId: number) => void;
  onOpenEvaluationPage: (applicantId: number) => void;
  onCompare: () => void;
  selectedForCompare: number[];
  onToggleCompare: (applicantId: number, checked: boolean) => void;
  onError: (msg: string) => void;
}) {
  const [educationFilter, setEducationFilter] = useState("all");
  const [skillFilter, setSkillFilter] = useState("all");
  const [evalStatusFilter, setEvalStatusFilter] = useState("all");
  const [appliedVacancyOnly, setAppliedVacancyOnly] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    applicants.forEach((a) => a.skills.forEach((s) => set.add(s)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [applicants]);

  const appliedIdsForVacancy = useMemo(() => {
    if (!selectedVacancy) return new Set<number>();
    return new Set(
      applications
        .filter((app) => String(app.vacancy_id) === selectedVacancy)
        .map((app) => app.applicant_id)
    );
  }, [applications, selectedVacancy]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applicants.filter((person) => {
      if (q) {
        const hit = anonymized
          ? `candidate #${person.id}`.includes(q) ||
            (person.field_of_study ?? "").toLowerCase().includes(q) ||
            person.skills.some((s) => s.toLowerCase().includes(q))
          : person.full_name.toLowerCase().includes(q) ||
            person.email.toLowerCase().includes(q) ||
            (person.field_of_study ?? "").toLowerCase().includes(q) ||
            person.skills.some((s) => s.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (educationFilter !== "all" && person.education_level !== educationFilter) return false;
      if (skillFilter !== "all" && !person.skills.includes(skillFilter)) return false;
      if (appliedVacancyOnly && selectedVacancy && !appliedIdsForVacancy.has(person.id)) return false;
      if (evalStatusFilter !== "all") {
        const ev = evaluations[person.id];
        if (evalStatusFilter === "not_evaluated" && ev) return false;
        if (evalStatusFilter === "verified_profile" && !person.profile_verified) return false;
        if (evalStatusFilter === "unverified_profile" && person.profile_verified) return false;
        if (["matched", "review_required", "unmet"].includes(evalStatusFilter)) {
          if (!ev || ev.result.mandatory_requirements_status !== evalStatusFilter) return false;
        }
      }
      return true;
    });
  }, [
    applicants,
    searchQuery,
    educationFilter,
    skillFilter,
    appliedVacancyOnly,
    selectedVacancy,
    appliedIdsForVacancy,
    evalStatusFilter,
    evaluations,
  ]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    const mul = sort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      if (sort.key === "experience") return (a.experience_years - b.experience_years) * mul;
      if (sort.key === "verified") return (Number(a.profile_verified) - Number(b.profile_verified)) * mul;
      if (sort.key === "score") {
        const sa = evaluations[a.id]?.result.overall_score ?? -1;
        const sb = evaluations[b.id]?.result.overall_score ?? -1;
        return (sa - sb) * mul;
      }
      const na = anonymized ? `Candidate #${a.id}` : a.full_name;
      const nb = anonymized ? `Candidate #${b.id}` : b.full_name;
      return na.localeCompare(nb) * mul;
    });
    return copy;
  }, [filtered, sort, evaluations, anonymized]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "score" || key === "experience" ? "desc" : "asc" }
    );
  }

  function clearFilters() {
    onSearchChange("");
    setEducationFilter("all");
    setSkillFilter("all");
    setEvalStatusFilter("all");
    setAppliedVacancyOnly(false);
    setPage(1);
  }

  const filterControls = (
    <>
      <Select
        aria-label="Filter by education"
        className="w-40"
        value={educationFilter}
        onChange={(e) => {
          setEducationFilter(e.target.value);
          setPage(1);
        }}
      >
        <option value="all">All education</option>
        <option value="unknown">Not provided</option>
        <option value="diploma">Diploma</option>
        <option value="bachelor">Bachelor</option>
        <option value="master">Master</option>
        <option value="phd">PhD</option>
      </Select>

      <Select
        aria-label="Filter by skill"
        className="w-40"
        value={skillFilter}
        onChange={(e) => {
          setSkillFilter(e.target.value);
          setPage(1);
        }}
      >
        <option value="all">All skills</option>
        {availableSkills.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Select>

      <Select
        aria-label="Filter by evaluation or verification status"
        className="w-44"
        value={evalStatusFilter}
        onChange={(e) => {
          setEvalStatusFilter(e.target.value);
          setPage(1);
        }}
      >
        <option value="all">All statuses</option>
        <option value="verified_profile">Profile verified</option>
        <option value="unverified_profile">Profile unverified</option>
        <option value="matched">Evaluated: Matched</option>
        <option value="review_required">Evaluated: Review required</option>
        <option value="unmet">Evaluated: Unmet</option>
        <option value="not_evaluated">Not evaluated yet</option>
      </Select>

      {selectedVacancy && (
        <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={appliedVacancyOnly}
            onChange={(e) => {
              setAppliedVacancyOnly(e.target.checked);
              setPage(1);
            }}
          />
          <span>Applicants to vacancy only</span>
        </label>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <FilterBar
        left={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                aria-label="Search candidates"
                className="w-60 pl-9"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, skill, field…"
              />
            </div>

            <div className="hidden items-center gap-2 xl:flex">{filterControls}</div>

            <Button
              variant="outline"
              size="sm"
              className="xl:hidden"
              onClick={() => setMobileFilterOpen(true)}
            >
              <SlidersHorizontal className="size-3.5" />
              Filters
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
            <VacancySelector
              vacancies={vacancies}
              value={selectedVacancy}
              onChange={onSelectVacancy}
              className="w-48"
              ariaLabel="Evaluation vacancy"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={
                selectedForCompare.length < 2 ||
                selectedForCompare.length > 10 ||
                !selectedVacancy ||
                busyKey === "compare"
              }
              onClick={onCompare}
            >
              {busyKey === "compare" ? "Comparing…" : `Compare (${selectedForCompare.length})`}
            </Button>
          </>
        }
      />

      <DataTable
        maxHeightClass="max-h-[600px]"
        footer={
          <>
            <div className="flex items-center gap-3">
              <span>
                Showing {sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, sorted.length)} of {sorted.length} applicants
              </span>
              <Select
                aria-label="Rows per page"
                className="h-7 w-24 text-xs"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <span className="tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </>
        }
      >
        <TableHeader sticky>
          <TableRow>
            <TableHead className="w-10">Cmp</TableHead>
            <TableHead>
              <button
                type="button"
                className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                onClick={() => toggleSort("name")}
              >
                Applicant <ArrowUpDown className="size-3" />
              </button>
            </TableHead>
            <TableHead>
              <button
                type="button"
                className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                onClick={() => toggleSort("experience")}
              >
                Education & Experience <ArrowUpDown className="size-3" />
              </button>
            </TableHead>
            <TableHead>Skills</TableHead>
            <TableHead>
              <button
                type="button"
                className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                onClick={() => toggleSort("verified")}
              >
                Verification <ArrowUpDown className="size-3" />
              </button>
            </TableHead>
            <TableHead>
              <button
                type="button"
                className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-foreground"
                onClick={() => toggleSort("score")}
              >
                Match Score <ArrowUpDown className="size-3" />
              </button>
            </TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {paginated.map((person) => {
            const evaluation = evaluations[person.id];
            const displayName = anonymized ? `Candidate #${person.id}` : person.full_name;
            return (
              <TableRow key={person.id}>
                <TableCell>
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    aria-label={`Select ${displayName} for comparison`}
                    checked={selectedForCompare.includes(person.id)}
                    onChange={(e) => onToggleCompare(person.id, e.target.checked)}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                      {anonymized
                        ? `#${person.id}`
                        : person.full_name
                            .split(" ")
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")}
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenDrawer(person.id)}
                        className="truncate text-left font-semibold text-foreground hover:text-primary cursor-pointer"
                      >
                        {displayName}
                      </button>
                      <div className="truncate text-xs text-muted-foreground">
                        {anonymized ? "Anonymized review mode" : person.email}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="font-medium capitalize">{person.education_level}</div>
                  <div className="text-xs text-muted-foreground">
                    {person.experience_years} yrs · {person.field_of_study ?? "Field not listed"}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex max-w-[180px] flex-wrap gap-1">
                    {person.skills.slice(0, 3).map((skill) => (
                      <Badge key={skill} variant="secondary">
                        {skill}
                      </Badge>
                    ))}
                    {person.skills.length > 3 && <Badge variant="outline">+{person.skills.length - 3}</Badge>}
                    {person.skills.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={person.profile_verified ? "verified" : "unverified"} />
                </TableCell>
                <TableCell>
                  {evaluation ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">
                          {evaluation.result.overall_score.toFixed(1)}%
                        </span>
                        <StatusBadge status={evaluation.result.mandatory_requirements_status} />
                      </div>
                      <Progress
                        value={evaluation.result.overall_score}
                        className="h-1.5 w-24"
                        label={`Score for ${displayName}`}
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Not evaluated</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      disabled={!selectedVacancy || busyKey === `eval-${person.id}`}
                      onClick={() => onEvaluate(person.id)}
                    >
                      {busyKey === `eval-${person.id}` ? "Running…" : evaluation ? "Re-eval" : "Evaluate"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onOpenDrawer(person.id)}>
                      Drawer
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onOpenEvaluationPage(person.id)}>
                      Full profile
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Export PDF report"
                      onClick={() =>
                        downloadWithAuth(
                          `/api/reports/applicants/${person.id}?format=pdf`,
                          `applicant_${person.id}.pdf`
                        ).catch((e: Error) => onError(e.message))
                      }
                    >
                      <FileText className="size-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
          {paginated.length === 0 && (
            <TableRow>
              <TableCell colSpan={7}>
                <EmptyState
                  icon={Users}
                  title="No matching applicants"
                  description="Try adjusting your search term or active filters."
                  action={
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Reset filters
                    </Button>
                  }
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </DataTable>

      {/* Mobile / Tablet Filter Sheet Drawer */}
      <Drawer
        open={mobileFilterOpen}
        title="Filter Applicants"
        eyebrow="Directory Filters"
        onClose={() => setMobileFilterOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
              <Filter className="size-3.5" />
              Criteria
            </div>
            <div className="flex flex-col gap-3">{filterControls}</div>
          </div>
          <div className="flex justify-between border-t border-border pt-4">
            <Button variant="outline" onClick={clearFilters}>
              Reset all
            </Button>
            <Button onClick={() => setMobileFilterOpen(false)}>Apply filters</Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
