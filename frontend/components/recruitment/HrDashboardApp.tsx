"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Briefcase,
  ClipboardList,
  Clock,
  LayoutDashboard,
  ListOrdered,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavItem } from "@/components/layout/Sidebar";
import { ActivityFeed, EvaluationSummaryItem } from "@/components/dashboard/ActivityFeed";
import { AnalyticsPanel, ScoreBucket } from "@/components/dashboard/AnalyticsPanel";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { BentoGrid } from "@/components/magicui/bento-grid";
import { BlurFade } from "@/components/magicui/blur-fade";
import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";
import { PasswordDialog } from "@/components/shared/PasswordDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import {
  AdminVacancy,
  Applicant,
  ApplicantProfile,
  Application,
  AuditEntry,
  ComparisonResult,
  DecisionRecord,
  DocumentItem,
  Evaluation,
  InterviewRecord,
  Ranking,
  RecruiterNote,
  StaffUser,
  Statistics,
  User,
  Vacancy,
  request,
} from "@/app/types";
import { AdminWorkspace } from "./AdminWorkspace";
import {
  ApplicationHistoryDialog,
  ApplicationsWorkspace,
  DecisionDialog,
  ScheduleInterviewDialog,
} from "./ApplicationsWorkspace";
import { CandidateDrawer } from "./CandidateDrawer";
import { CandidateEvaluationView } from "./CandidateEvaluationView";
import { CandidateTable } from "./CandidateTable";
import { RankingWorkspace } from "./RankingWorkspace";
import { ReportsWorkspace } from "./ReportsWorkspace";
import { VacancyWorkspace } from "./VacancyWorkspace";

type Tab =
  | "overview"
  | "applications"
  | "candidates"
  | "evaluation"
  | "rankings"
  | "vacancies"
  | "reports"
  | "admin";

export function HrDashboardApp({
  user,
  vacancies,
  darkMode,
  onToggleDark,
  onSignOut,
  onRefreshVacancies,
  onNotice,
  onError,
}: {
  user: User;
  vacancies: Vacancy[];
  darkMode: boolean;
  onToggleDark: () => void;
  onSignOut: () => void;
  onRefreshVacancies: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [initialLoading, setInitialLoading] = useState(true);
  const [globalSearch, setGlobalSearch] = useState("");
  const [anonymized, setAnonymized] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Domain state
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [selectedVacancy, setSelectedVacancy] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(null);

  // Evaluation & ranking caches (per vacancy)
  const [evaluationsByVacancy, setEvaluationsByVacancy] = useState<
    Record<number, Record<number, Evaluation>>
  >({});
  const [rankingsByVacancy, setRankingsByVacancy] = useState<Record<number, Ranking[]>>({});
  const [loadingRankings, setLoadingRankings] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<number[]>([]);
  const [comparison, setComparison] = useState<ComparisonResult[]>([]);

  // Drawer & Dialog state
  const [drawerCandidate, setDrawerCandidate] = useState<ApplicantProfile | null>(null);
  const [drawerDocs, setDrawerDocs] = useState<DocumentItem[]>([]);
  const [historyState, setHistoryState] = useState<{
    application: Application;
    interviews: InterviewRecord[];
    decisions: DecisionRecord[];
    notes: RecruiterNote[];
  } | null>(null);
  const [interviewModal, setInterviewModal] = useState<Application | null>(null);
  const [decisionModal, setDecisionModal] = useState<{
    application: Application;
    decision: "offer_made" | "hired" | "not_selected";
  } | null>(null);
  const [addApplicantOpen, setAddApplicantOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  // Admin state
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [adminVacancies, setAdminVacancies] = useState<AdminVacancy[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (!selectedVacancy && vacancies.length > 0) {
      setSelectedVacancy(String(vacancies[0].id));
    }
  }, [vacancies, selectedVacancy]);

  const loadWorkspace = useCallback(async () => {
    async function fetchAllApplicants(): Promise<Applicant[]> {
      const collected: Applicant[] = [];
      const pageLimit = 200;
      for (let offset = 0; ; offset += pageLimit) {
        const batch = await request<Applicant[]>(`/api/applicants?offset=${offset}&limit=${pageLimit}`);
        collected.push(...batch);
        if (batch.length < pageLimit) break;
      }
      return collected;
    }

    const requests: Promise<unknown>[] = [
      fetchAllApplicants().then((list) => {
        setApplicants(list);
        setSelectedCandidateId((prev) => prev ?? (list[0]?.id ?? null));
      }),
      request<Application[]>("/api/applications").then(setApplications),
      request<Statistics>("/api/dashboard/statistics").then(setStatistics),
      request<AdminVacancy[]>("/api/admin/vacancies").then(setAdminVacancies),
    ];

    if (user.role === "administrator") {
      requests.push(
        request<StaffUser[]>("/api/admin/users").then(setStaffUsers),
        request<AuditEntry[]>("/api/admin/audit-logs?limit=50").then(setAuditEntries)
      );
    }

    try {
      await Promise.all(requests);
    } finally {
      setInitialLoading(false);
    }
  }, [user.role]);

  const loadAllRankings = useCallback(async () => {
    if (vacancies.length === 0) return;
    setLoadingRankings(true);
    try {
      const results = await Promise.all(
        vacancies.map((v) =>
          request<{ ranking: Ranking[] }>(`/api/vacancies/${v.id}/ranking`)
            .then((res) => ({ vid: v.id, ranking: res.ranking }))
            .catch(() => ({ vid: v.id, ranking: [] as Ranking[] }))
        )
      );
      const next: Record<number, Ranking[]> = {};
      results.forEach(({ vid, ranking }) => {
        next[vid] = ranking;
      });
      setRankingsByVacancy(next);
    } finally {
      setLoadingRankings(false);
    }
  }, [vacancies]);

  useEffect(() => {
    loadWorkspace().catch((e: Error) => onError(e.message));
  }, [loadWorkspace, onError]);

  useEffect(() => {
    loadAllRankings().catch(() => {});
  }, [loadAllRankings]);

  async function refreshAll() {
    await Promise.all([loadWorkspace(), onRefreshVacancies()]);
    await loadAllRankings();
  }

  // Evaluation map for currently active vacancy (falling back to preloaded ranking data if not evaluated live yet)
  const currentVacancyEvaluations = useMemo(() => {
    const vid = Number(selectedVacancy);
    if (!vid) return {};
    const map: Record<number, Evaluation> = { ...(evaluationsByVacancy[vid] ?? {}) };
    (rankingsByVacancy[vid] ?? []).forEach((rankItem) => {
      if (!map[rankItem.applicant_id]) {
        map[rankItem.applicant_id] = {
          id: 0,
          result: {
            overall_score: rankItem.score,
            criterion_scores: rankItem.criterion_scores,
            configured_weights: rankItem.configured_weights,
            requirement_details: rankItem.requirement_details,
            rule_trace: rankItem.rule_trace,
            mandatory_requirements_status: rankItem.mandatory_requirements_status,
            explanation: rankItem.explanation,
            human_review_required: true,
          },
        };
      }
    });
    return map;
  }, [selectedVacancy, evaluationsByVacancy, rankingsByVacancy]);

  // Dashboard score distribution strictly from real Prolog rankings across active vacancies
  const scoreBuckets: ScoreBucket[] = useMemo(() => {
    const buckets: ScoreBucket[] = [
      { range: "0–39%", count: 0, color: "#dc2626" },
      { range: "40–59%", count: 0, color: "#d97706" },
      { range: "60–79%", count: 0, color: "#3559e0" },
      { range: "80–100%", count: 0, color: "#059669" },
    ];
    Object.values(rankingsByVacancy)
      .flat()
      .forEach((row) => {
        if (row.score < 40) buckets[0].count += 1;
        else if (row.score < 60) buckets[1].count += 1;
        else if (row.score < 80) buckets[2].count += 1;
        else buckets[3].count += 1;
      });
    return buckets;
  }, [rankingsByVacancy]);

  // Dashboard Recent Evaluation Results derived strictly from real rankings + in-session evaluations
  const recentEvaluations: EvaluationSummaryItem[] = useMemo(() => {
    const items: EvaluationSummaryItem[] = [];
    Object.entries(rankingsByVacancy).forEach(([vidRaw, rows]) => {
      const vid = Number(vidRaw);
      const vacancyTitle = vacancies.find((v) => v.id === vid)?.title ?? `Vacancy #${vid}`;
      rows.slice(0, 3).forEach((row) => {
        items.push({
          applicantId: row.applicant_id,
          applicantName: anonymized ? `Candidate #${row.applicant_id}` : row.applicant_name,
          vacancyTitle,
          score: row.score,
          mandatoryStatus: row.mandatory_requirements_status,
          onInspect: () => {
            setSelectedVacancy(String(vid));
            setSelectedCandidateId(row.applicant_id);
            setActiveTab("evaluation");
          },
        });
      });
    });
    return items.sort((a, b) => b.score - a.score).slice(0, 6);
  }, [rankingsByVacancy, vacancies, anonymized]);

  async function evaluateCandidate(applicantId: number) {
    if (!selectedVacancy) {
      onError("Select a vacancy before running Prolog evaluation.");
      return;
    }
    const vid = Number(selectedVacancy);
    setBusyKey(`eval-${applicantId}`);
    try {
      const result = await request<Evaluation>(`/api/applicants/${applicantId}/evaluate/${vid}`, {
        method: "POST",
      });
      setEvaluationsByVacancy((prev) => ({
        ...prev,
        [vid]: {
          ...(prev[vid] ?? {}),
          [applicantId]: result,
        },
      }));
      onNotice(`Prolog evaluation updated (${result.result.overall_score.toFixed(1)}%).`);
      await Promise.all([loadWorkspace(), loadAllRankings()]);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function loadSingleRanking() {
    if (!selectedVacancy) return;
    const vid = Number(selectedVacancy);
    setBusyKey("ranking");
    try {
      const data = await request<{ ranking: Ranking[] }>(`/api/vacancies/${vid}/ranking`);
      setRankingsByVacancy((prev) => ({ ...prev, [vid]: data.ranking }));
      onNotice(`Ranked ${data.ranking.length} applicant(s) using Prolog.`);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function compareCandidates() {
    if (!selectedVacancy || selectedForCompare.length < 2) {
      onError("Select between 2 and 10 candidates to compare.");
      return;
    }
    setBusyKey("compare");
    try {
      const data = await request<{ candidates: ComparisonResult[] }>(
        `/api/vacancies/${selectedVacancy}/compare`,
        {
          method: "POST",
          body: JSON.stringify(selectedForCompare),
        }
      );
      setComparison(data.candidates);
      setActiveTab("rankings");
      onNotice(`Comparison matrix ready for ${data.candidates.length} candidates.`);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function openDrawer(applicantId: number) {
    setBusyKey(`drawer-${applicantId}`);
    try {
      const [profile, docs] = await Promise.all([
        request<ApplicantProfile>(`/api/applicants/${applicantId}/details`),
        request<DocumentItem[]>(`/api/applicants/${applicantId}/documents`),
      ]);
      setDrawerCandidate(profile);
      setDrawerDocs(docs);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function openHistory(application: Application) {
    setBusyKey(`hist-${application.id}`);
    try {
      const [interviews, decisions, notes] = await Promise.all([
        request<InterviewRecord[]>(`/api/applications/${application.id}/interviews`),
        request<DecisionRecord[]>(`/api/applications/${application.id}/decisions`),
        request<RecruiterNote[]>(`/api/applications/${application.id}/notes`),
      ]);
      setHistoryState({ application, interviews, decisions, notes });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function updateApplicationStatus(applicationId: number, status: string) {
    setBusyKey(`status-${applicationId}`);
    try {
      await request(`/api/applications/${applicationId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadWorkspace();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddApplicant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusyKey("add-applicant");
    try {
      await request<Applicant>("/api/applicants", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.get("name"),
          email: form.get("email"),
          education_level: form.get("education"),
          field_of_study: form.get("field") || null,
          experience_years: Number(form.get("experience")),
          profile_verified: false,
          skills: String(form.get("skills") ?? "")
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean)
            .map((name) => ({ name, verified: false })),
        }),
      });
      formElement.reset();
      setAddApplicantOpen(false);
      onNotice("Applicant added for HR verification.");
      await refreshAll();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  const navItems: NavItem[] = [
    { id: "overview", label: "Dashboard", group: "Overview", icon: LayoutDashboard },
    {
      id: "applications",
      label: "Applications",
      group: "Recruitment",
      icon: ClipboardList,
      count: applications.length,
    },
    { id: "candidates", label: "Candidates", group: "Recruitment", icon: Users, count: applicants.length },
    { id: "evaluation", label: "Evaluation & Prolog", group: "Recruitment", icon: Sparkles },
    { id: "rankings", label: "Rankings", group: "Recruitment", icon: ListOrdered },
    { id: "vacancies", label: "Vacancies", group: "Recruitment", icon: Briefcase, count: vacancies.length },
    { id: "reports", label: "Reports & Analytics", group: "Insights", icon: BarChart3 },
    { id: "admin", label: "Administration", group: "System", icon: ShieldCheck, adminOnly: true },
  ];

  const pageMeta: Record<Tab, { eyebrow: string; title: string; description: string }> = {
    overview: {
      eyebrow: "Operations Overview",
      title: "Recruitment Dashboard",
      description: "Live hiring metrics, Prolog score distribution, pipeline stages, and recent activity.",
    },
    applications: {
      eyebrow: "Workflow Pipeline",
      title: "Applications",
      description: "Track submissions, schedule interviews, and record documented HR hiring decisions.",
    },
    candidates: {
      eyebrow: "Talent Database",
      title: "Applicant Management",
      description: "Filter candidates, verify credentials in the drawer, compare shortlists, and launch evaluations.",
    },
    evaluation: {
      eyebrow: "Explainable Inference",
      title: "Candidate Profile & Prolog Evaluation",
      description: "Inspect verified evidence against explicit criteria with weighted scores and rule traces.",
    },
    rankings: {
      eyebrow: "Decision Support",
      title: "Candidate Rankings",
      description: "Deterministic SWI-Prolog candidate ranking to inform human recruitment review.",
    },
    vacancies: {
      eyebrow: "Role Requirements",
      title: "Vacancy Management",
      description: "Define structured requirements, O*NET skills, and criterion weights per vacancy.",
    },
    reports: {
      eyebrow: "Insights & Compliance",
      title: "Reports & Analytics",
      description: "Live recruitment metrics, qualification gap diagnostics, and CSV/PDF reporting.",
    },
    admin: {
      eyebrow: "System Control",
      title: "Administration",
      description: "Manage staff & applicant accounts, vacancy lifecycles, and immutable audit logs.",
    },
  };

  const currentMeta = pageMeta[activeTab];

  return (
    <>
      <AppShell
        navItems={navItems}
        activeTab={activeTab}
        onSelectTab={(id) => setActiveTab(id as Tab)}
        breadcrumbs={[
          { label: "Peoplewise", onClick: () => setActiveTab("overview") },
          { label: currentMeta.title },
        ]}
        user={user}
        darkMode={darkMode}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        onGlobalSearchSubmit={() => setActiveTab("candidates")}
        onToggleDark={onToggleDark}
        onOpenPassword={() => setPasswordOpen(true)}
        onSignOut={onSignOut}
        topbarActions={
          <Button variant="outline" size="sm" onClick={() => setAddApplicantOpen(true)}>
            <UserPlus className="size-3.5" />
            <span className="hidden sm:inline">Add applicant</span>
          </Button>
        }
      >
        <div className="space-y-6">
          <PageHeader
            eyebrow={currentMeta.eyebrow}
            title={currentMeta.title}
            description={currentMeta.description}
            actions={
              activeTab === "overview" ? (
                <>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab("vacancies")}>
                    <Briefcase className="size-3.5" />
                    Vacancies
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab("rankings")}>
                    <ListOrdered className="size-3.5" />
                    View rankings
                  </Button>
                  <Button size="sm" onClick={() => setAddApplicantOpen(true)}>
                    <Plus className="size-3.5" />
                    Add applicant
                  </Button>
                </>
              ) : activeTab === "candidates" ? (
                <Button size="sm" onClick={() => setAddApplicantOpen(true)}>
                  <UserPlus className="size-3.5" />
                  Add applicant
                </Button>
              ) : undefined
            }
          />

          {initialLoading ? (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="rounded-xl border border-border bg-card p-2">
                    <LoadingSkeleton rows={2} />
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-border bg-card p-2">
                <LoadingSkeleton rows={5} />
              </div>
            </div>
          ) : (
            <BlurFade key={activeTab} duration={0.18}>
              {activeTab === "overview" && (
                <div className="space-y-6">
                  <BentoGrid>
                    <MetricCard
                      label="Total Applicants"
                      value={statistics?.total_applicants ?? applicants.length}
                      description="Active talent profiles stored in PostgreSQL knowledge base."
                      icon={Users}
                      badge={<StatusBadge status="active" label="Live" />}
                      actionLabel="Browse candidates"
                      onAction={() => setActiveTab("candidates")}
                    />
                    <MetricCard
                      label="Active Vacancies"
                      value={statistics?.active_vacancies ?? vacancies.length}
                      description="Open roles configured with weighted Prolog rules."
                      icon={Briefcase}
                      badge={<StatusBadge status="active" label="Open" />}
                      actionLabel="Manage vacancies"
                      onAction={() => setActiveTab("vacancies")}
                    />
                    <MetricCard
                      label="Evaluated Candidates"
                      value={statistics?.evaluated_applicants ?? 0}
                      description="Candidates assessed against vacancy criteria via SWI-Prolog."
                      icon={UserCheck}
                      badge={<StatusBadge status="completed" label="Prolog" />}
                      actionLabel="Inspect evaluations"
                      onAction={() => setActiveTab("evaluation")}
                    />
                    <MetricCard
                      label="Awaiting Review"
                      value={statistics?.pending_applications ?? 0}
                      description="Submitted or under-review applications needing HR attention."
                      icon={Clock}
                      badge={<StatusBadge status="pending" label="Action" />}
                      actionLabel="Open pipeline"
                      onAction={() => setActiveTab("applications")}
                    />
                  </BentoGrid>

                  <AnalyticsPanel
                    statistics={statistics}
                    scoreBuckets={scoreBuckets}
                    loadingScores={loadingRankings}
                  />

                  <ActivityFeed
                    applications={applications}
                    recentEvaluations={recentEvaluations}
                    anonymized={anonymized}
                    onViewApplications={() => setActiveTab("applications")}
                    onViewCandidates={() => setActiveTab("evaluation")}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-primary" />
                      <span>
                        Human oversight active: Prolog produces explainable scores and evidence matrices; all
                        hiring decisions remain with authorized HR staff.
                      </span>
                    </div>
                    <Button variant="ghost" size="sm" onClick={refreshAll}>
                      <RefreshCw className="size-3.5" />
                      Sync data
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === "applications" && (
                <ApplicationsWorkspace
                  applications={applications}
                  vacancies={vacancies}
                  anonymized={anonymized}
                  busyKey={busyKey}
                  onUpdateStatus={updateApplicationStatus}
                  onInspectCandidate={(applicantId, vacancyId) => {
                    setSelectedCandidateId(applicantId);
                    setSelectedVacancy(String(vacancyId));
                    setActiveTab("evaluation");
                  }}
                  onOpenHistory={openHistory}
                  onOpenInterview={setInterviewModal}
                  onOpenDecision={(app, decision) => setDecisionModal({ application: app, decision })}
                />
              )}

              {activeTab === "candidates" && (
                <CandidateTable
                  applicants={applicants}
                  applications={applications}
                  vacancies={vacancies}
                  selectedVacancy={selectedVacancy}
                  evaluations={currentVacancyEvaluations}
                  anonymized={anonymized}
                  busyKey={busyKey}
                  searchQuery={globalSearch}
                  onSearchChange={setGlobalSearch}
                  onSelectVacancy={(val) => {
                    setSelectedVacancy(val);
                    setComparison([]);
                  }}
                  onToggleAnonymize={() => setAnonymized((a) => !a)}
                  onEvaluate={evaluateCandidate}
                  onOpenDrawer={openDrawer}
                  onOpenEvaluationPage={(id) => {
                    setSelectedCandidateId(id);
                    setActiveTab("evaluation");
                  }}
                  onCompare={compareCandidates}
                  selectedForCompare={selectedForCompare}
                  onToggleCompare={(id, checked) =>
                    setSelectedForCompare((prev) =>
                      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id)
                    )
                  }
                  onError={onError}
                />
              )}

              {activeTab === "evaluation" && (
                <CandidateEvaluationView
                  applicants={applicants}
                  applications={applications}
                  vacancies={vacancies}
                  selectedCandidateId={selectedCandidateId}
                  selectedVacancy={selectedVacancy}
                  evaluations={currentVacancyEvaluations}
                  anonymized={anonymized}
                  busyKey={busyKey}
                  onSelectCandidate={setSelectedCandidateId}
                  onSelectVacancy={setSelectedVacancy}
                  onEvaluate={evaluateCandidate}
                  onOpenDecision={(app, decision) => setDecisionModal({ application: app, decision })}
                  onOpenInterview={setInterviewModal}
                  onWorkspaceRefresh={refreshAll}
                  onNotice={onNotice}
                  onError={onError}
                />
              )}

              {activeTab === "rankings" && (
                <RankingWorkspace
                  vacancies={vacancies}
                  selectedVacancy={selectedVacancy}
                  ranking={rankingsByVacancy[Number(selectedVacancy)] ?? []}
                  comparison={comparison}
                  anonymized={anonymized}
                  busyKey={busyKey}
                  onSelectVacancy={(val) => {
                    setSelectedVacancy(val);
                    setComparison([]);
                  }}
                  onLoadRanking={loadSingleRanking}
                  onToggleAnonymize={() => setAnonymized((a) => !a)}
                  onClearComparison={() => {
                    setComparison([]);
                    setSelectedForCompare([]);
                  }}
                  onViewCandidate={(id) => {
                    setSelectedCandidateId(id);
                    setActiveTab("evaluation");
                  }}
                  onError={onError}
                />
              )}

              {activeTab === "vacancies" && (
                <VacancyWorkspace
                  vacancies={vacancies}
                  adminVacancies={adminVacancies}
                  applications={applications}
                  isAdmin={user.role === "administrator"}
                  onRefreshAll={refreshAll}
                  onNotice={onNotice}
                  onError={onError}
                />
              )}

              {activeTab === "reports" && (
                <ReportsWorkspace
                  statistics={statistics}
                  vacancies={vacancies}
                  applicants={applicants}
                  applications={applications}
                  rankingsByVacancy={rankingsByVacancy}
                  selectedVacancy={selectedVacancy}
                  loadingRankings={loadingRankings}
                  anonymized={anonymized}
                  onSelectVacancy={setSelectedVacancy}
                  onRefreshRankings={loadAllRankings}
                  onInspectCandidate={(applicantId, vacancyId) => {
                    setSelectedCandidateId(applicantId);
                    setSelectedVacancy(String(vacancyId));
                    setActiveTab("evaluation");
                  }}
                  onError={onError}
                />
              )}

              {activeTab === "admin" && user.role === "administrator" && (
                <AdminWorkspace
                  currentUser={user}
                  statistics={statistics}
                  staffUsers={staffUsers}
                  applicants={applicants}
                  adminVacancies={adminVacancies}
                  auditEntries={auditEntries}
                  onNavigate={(tab) => setActiveTab(tab as Tab)}
                  onRefresh={refreshAll}
                  onNotice={onNotice}
                  onError={onError}
                />
              )}
            </BlurFade>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-5 text-xs text-muted-foreground">
            <span>Peoplewise · Intelligent HR Recruitment Platform</span>
            <span>Deterministic SWI-Prolog Inference · Human HR Decision Authority</span>
          </footer>
        </div>
      </AppShell>

      <CandidateDrawer
        candidate={drawerCandidate}
        documents={drawerDocs}
        isAdmin={user.role === "administrator"}
        anonymized={anonymized}
        onClose={() => setDrawerCandidate(null)}
        onReloadCandidate={openDrawer}
        onWorkspaceRefresh={refreshAll}
        onOpenFullEvaluation={(id) => {
          setDrawerCandidate(null);
          setSelectedCandidateId(id);
          setActiveTab("evaluation");
        }}
        onNotice={onNotice}
        onError={onError}
      />

      {historyState && (
        <ApplicationHistoryDialog
          application={historyState.application}
          interviews={historyState.interviews}
          decisions={historyState.decisions}
          notes={historyState.notes}
          anonymized={anonymized}
          onClose={() => setHistoryState(null)}
          onReloadHistory={openHistory}
          onRefresh={refreshAll}
          onError={onError}
        />
      )}

      {interviewModal && (
        <ScheduleInterviewDialog
          application={interviewModal}
          anonymized={anonymized}
          onClose={() => setInterviewModal(null)}
          onScheduled={async () => {
            onNotice("Interview scheduled.");
            await refreshAll();
          }}
          onError={onError}
        />
      )}

      {decisionModal && (
        <DecisionDialog
          application={decisionModal.application}
          decision={decisionModal.decision}
          anonymized={anonymized}
          onClose={() => setDecisionModal(null)}
          onRecorded={async () => {
            onNotice("Human decision recorded and audited.");
            await refreshAll();
          }}
          onError={onError}
        />
      )}

      {addApplicantOpen && (
        <Dialog
          title="Add applicant"
          eyebrow="New Candidate"
          subtitle="Create a candidate profile for HR review and Prolog evaluation."
          onClose={() => setAddApplicantOpen(false)}
        >
          <form onSubmit={handleAddApplicant} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Full name</span>
                <Input name="name" required placeholder="Alex Morgan" />
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Email</span>
                <Input name="email" type="email" required placeholder="alex@example.com" />
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Education</span>
                <Select name="education" defaultValue="bachelor">
                  <option value="unknown">Not provided</option>
                  <option value="diploma">Diploma</option>
                  <option value="bachelor">Bachelor</option>
                  <option value="master">Master</option>
                  <option value="phd">PhD</option>
                </Select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Years of experience</span>
                <Input name="experience" type="number" min="0" max="80" step="0.5" defaultValue="0" />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Field of study</span>
              <Input name="field" placeholder="Computer Science" />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Skills (comma separated)</span>
              <Input name="skills" placeholder="Python, SQL, Git" />
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" onClick={() => setAddApplicantOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyKey === "add-applicant"}>
                {busyKey === "add-applicant" ? "Saving…" : "Save applicant"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {passwordOpen && (
        <PasswordDialog
          onClose={() => setPasswordOpen(false)}
          onSuccess={onNotice}
          onError={onError}
        />
      )}
    </>
  );
}
