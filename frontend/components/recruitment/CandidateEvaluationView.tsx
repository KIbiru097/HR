"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Download,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Applicant,
  ApplicantProfile,
  Application,
  DocumentItem,
  Evaluation,
  Vacancy,
  downloadWithAuth,
  request,
} from "@/app/types";
import { EvaluationExplanation } from "./EvaluationExplanation";
import { MatchScore } from "./MatchScore";
import { RequirementMatrix } from "./RequirementMatrix";
import { VacancySelector } from "./VacancySelector";

export function CandidateEvaluationView({
  applicants,
  applications,
  vacancies,
  selectedCandidateId,
  selectedVacancy,
  evaluations,
  anonymized,
  busyKey,
  onSelectCandidate,
  onSelectVacancy,
  onEvaluate,
  onOpenDecision,
  onOpenInterview,
  onWorkspaceRefresh,
  onNotice,
  onError,
}: {
  applicants: Applicant[];
  applications: Application[];
  vacancies: Vacancy[];
  selectedCandidateId: number | null;
  selectedVacancy: string;
  evaluations: Record<number, Evaluation>;
  anonymized: boolean;
  busyKey: string | null;
  onSelectCandidate: (id: number) => void;
  onSelectVacancy: (id: string) => void;
  onEvaluate: (applicantId: number) => Promise<void>;
  onOpenDecision: (application: Application, decision: "offer_made" | "hired" | "not_selected") => void;
  onOpenInterview: (application: Application) => void;
  onWorkspaceRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [masterSearch, setMasterSearch] = useState("");
  const [profile, setProfile] = useState<ApplicantProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState<string | null>(null);

  const activeId = selectedCandidateId ?? applicants[0]?.id ?? null;

  useEffect(() => {
    if (!activeId) {
      setProfile(null);
      setDocuments([]);
      return;
    }
    let cancelled = false;
    setLoadingProfile(true);
    Promise.all([
      request<ApplicantProfile>(`/api/applicants/${activeId}/details`),
      request<DocumentItem[]>(`/api/applicants/${activeId}/documents`),
    ])
      .then(([p, d]) => {
        if (!cancelled) {
          setProfile(p);
          setDocuments(d);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) onError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, onError]);

  async function reloadProfile() {
    if (!activeId) return;
    const [p, d] = await Promise.all([
      request<ApplicantProfile>(`/api/applicants/${activeId}/details`),
      request<DocumentItem[]>(`/api/applicants/${activeId}/documents`),
    ]);
    setProfile(p);
    setDocuments(d);
  }

  async function verifyProfile(verified: boolean) {
    if (!profile) return;
    setVerifyBusy("profile");
    try {
      await request(`/api/applicants/${profile.id}/verify?verified=${verified}`, { method: "PATCH" });
      await Promise.all([reloadProfile(), onWorkspaceRefresh()]);
      onNotice(verified ? "Profile verified." : "Profile marked unverified.");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setVerifyBusy(null);
    }
  }

  async function verifyEvidence(kind: "skills" | "certifications", name: string, verified: boolean) {
    if (!profile) return;
    const current = profile[kind].map((item) => ({
      ...item,
      verified: item.name === name ? verified : item.verified,
    }));
    setVerifyBusy(`${kind}-${name}`);
    try {
      await request(`/api/applicants/${profile.id}/evidence`, {
        method: "PATCH",
        body: JSON.stringify({
          skills: kind === "skills" ? current : profile.skills,
          certifications: kind === "certifications" ? current : profile.certifications,
        }),
      });
      await Promise.all([reloadProfile(), onWorkspaceRefresh()]);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setVerifyBusy(null);
    }
  }

  async function verifyRecord(kind: "education" | "experience" | "projects", id: number, verified: boolean) {
    if (!profile) return;
    setVerifyBusy(`${kind}-${id}`);
    try {
      await request(`/api/applicants/${profile.id}/${kind}/${id}/verify?verified=${verified}`, {
        method: "PATCH",
      });
      await reloadProfile();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setVerifyBusy(null);
    }
  }

  const masterList = applicants.filter((a) => {
    const q = masterSearch.trim().toLowerCase();
    if (!q) return true;
    if (anonymized) return `candidate #${a.id}`.includes(q);
    return a.full_name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q);
  });

  const activeEvaluation = activeId ? evaluations[activeId] : undefined;
  const candidateApps = activeId ? applications.filter((a) => a.applicant_id === activeId) : [];
  const matchingApp = candidateApps.find((a) => String(a.vacancy_id) === selectedVacancy) ?? candidateApps[0];
  const displayName = profile ? (anonymized ? `Candidate #${profile.id}` : profile.full_name) : "";

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Master Candidate List */}
      <Card className="flex flex-col lg:col-span-4 lg:max-h-[calc(100vh-14rem)]">
        <CardHeader className="border-b border-border pb-3">
          <CardTitle className="text-base">Candidates ({applicants.length})</CardTitle>
          <div className="relative pt-1">
            <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              aria-label="Filter candidates in master list"
              className="pl-9"
              value={masterSearch}
              onChange={(e) => setMasterSearch(e.target.value)}
              placeholder="Find candidate…"
            />
          </div>
        </CardHeader>
        <div className="flex-1 divide-y divide-border overflow-y-auto">
          {masterList.map((item) => {
            const selected = item.id === activeId;
            const ev = evaluations[item.id];
            const itemLabel = anonymized ? `Candidate #${item.id}` : item.full_name;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectCandidate(item.id)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                  selected ? "bg-accent/80" : "hover:bg-muted/40"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">{itemLabel}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {item.education_level} · {item.experience_years} yrs
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {ev ? (
                    <Badge variant={ev.result.mandatory_requirements_status === "matched" ? "success" : "warning"}>
                      {ev.result.overall_score.toFixed(0)}%
                    </Badge>
                  ) : (
                    <Badge variant={item.profile_verified ? "success" : "neutral"}>
                      {item.profile_verified ? "Verified" : "Unverified"}
                    </Badge>
                  )}
                </div>
              </button>
            );
          })}
          {masterList.length === 0 && (
            <EmptyState title="No candidates" description="Adjust search or add a new applicant." />
          )}
        </div>
      </Card>

      {/* Detail Profile + Prolog Evaluation Workspace */}
      <div className="space-y-6 lg:col-span-8">
        {loadingProfile ? (
          <Card>
            <LoadingSkeleton rows={6} />
          </Card>
        ) : !profile ? (
          <Card>
            <EmptyState
              icon={UserCheck}
              title="Select a candidate"
              description="Choose an applicant from the list to inspect credentials and run Prolog evaluation."
            />
          </Card>
        ) : (
          <>
            {/* Identity & Evaluation Trigger Header */}
            <Card>
              <CardContent className="space-y-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-xl font-semibold text-foreground">{displayName}</h2>
                      <StatusBadge status={profile.profile_verified ? "verified" : "unverified"} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="size-3.5" />
                        {anonymized ? "Hidden in anonymous mode" : profile.email}
                      </span>
                      {profile.phone && !anonymized && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="size-3.5" />
                          {profile.phone}
                        </span>
                      )}
                      {profile.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {profile.location}
                        </span>
                      )}
                    </div>
                    {profile.summary && (
                      <p className="pt-1 text-sm text-muted-foreground">{profile.summary}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        downloadWithAuth(
                          `/api/reports/applicants/${profile.id}?format=pdf`,
                          `applicant_${profile.id}.pdf`
                        ).catch((e: Error) => onError(e.message))
                      }
                    >
                      <Download className="size-3.5" />
                      PDF Report
                    </Button>
                  </div>
                </div>

                {/* Vacancy Evaluation Bar + HR Review Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">Target Vacancy</span>
                    <VacancySelector
                      vacancies={vacancies}
                      value={selectedVacancy}
                      onChange={onSelectVacancy}
                      className="w-56"
                    />
                    <Button
                      size="sm"
                      disabled={!selectedVacancy || busyKey === `eval-${profile.id}`}
                      onClick={() => onEvaluate(profile.id)}
                    >
                      <Sparkles className="size-3.5" />
                      {busyKey === `eval-${profile.id}`
                        ? "Evaluating…"
                        : activeEvaluation
                        ? "Re-evaluate with Prolog"
                        : "Evaluate with Prolog"}
                    </Button>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={profile.profile_verified}
                      disabled={verifyBusy === "profile"}
                      onChange={(e) => verifyProfile(e.target.checked)}
                    />
                    <span>Profile verified</span>
                  </label>
                </div>

                {/* Applied Vacancy & Human Review Actions */}
                {matchingApp && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-muted-foreground">Applied role:</span>
                      <span className="font-semibold text-foreground">{matchingApp.vacancy_title}</span>
                      <StatusBadge status={matchingApp.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={["hired", "not_selected", "withdrawn"].includes(matchingApp.status)}
                        onClick={() => onOpenInterview(matchingApp)}
                      >
                        Schedule interview
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={matchingApp.status === "offer_made" || matchingApp.status === "hired"}
                        onClick={() => onOpenDecision(matchingApp, "offer_made")}
                      >
                        Offer
                      </Button>
                      <Button
                        size="sm"
                        disabled={matchingApp.status === "hired"}
                        onClick={() => onOpenDecision(matchingApp, "hired")}
                      >
                        Hire
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={matchingApp.status === "not_selected"}
                        onClick={() => onOpenDecision(matchingApp, "not_selected")}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Prolog Evaluation & Explanation Section */}
            {activeEvaluation ? (
              <div className="space-y-6">
                <MatchScore
                  score={activeEvaluation.result.overall_score}
                  mandatoryStatus={activeEvaluation.result.mandatory_requirements_status}
                  explanation={activeEvaluation.result.explanation}
                  humanReviewRequired={activeEvaluation.result.human_review_required}
                />

                <EvaluationExplanation
                  ruleTrace={activeEvaluation.result.rule_trace ?? []}
                  requirementDetails={activeEvaluation.result.requirement_details ?? []}
                />

                <RequirementMatrix
                  requirementDetails={activeEvaluation.result.requirement_details ?? []}
                  ruleTrace={activeEvaluation.result.rule_trace ?? []}
                  profile={profile}
                />
              </div>
            ) : (
              <Card>
                <EmptyState
                  icon={Sparkles}
                  title="No Prolog evaluation for this session yet"
                  description="Select a target vacancy above and click Evaluate with Prolog to inspect the Requirement Evidence Matrix and rule trace."
                  action={
                    <Button
                      disabled={!selectedVacancy || busyKey === `eval-${profile.id}`}
                      onClick={() => onEvaluate(profile.id)}
                    >
                      Run Prolog Evaluation
                    </Button>
                  }
                />
              </Card>
            )}

            {/* Structured Evidence & Credential Verification */}
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" />
                    <CardTitle className="text-base">Skills & Certifications</CardTitle>
                  </div>
                  <CardDescription>Toggle verification flags and re-evaluate to update Prolog status.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">Skills</div>
                    {profile.skills.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {profile.skills.map((s) => (
                          <label
                            key={s.name}
                            className="flex items-center justify-between px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                          >
                            <span>{s.name}</span>
                            <span className="inline-flex items-center gap-2">
                              <StatusBadge status={s.verified ? "verified" : "unverified"} />
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={s.verified}
                                disabled={verifyBusy === `skills-${s.name}`}
                                onChange={(e) => verifyEvidence("skills", s.name, e.target.checked)}
                              />
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No skills listed.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">Certifications</div>
                    {profile.certifications.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {profile.certifications.map((c) => (
                          <label
                            key={c.name}
                            className="flex items-center justify-between px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                          >
                            <span>{c.name}</span>
                            <span className="inline-flex items-center gap-2">
                              <StatusBadge status={c.verified ? "verified" : "unverified"} />
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={c.verified}
                                disabled={verifyBusy === `certifications-${c.name}`}
                                onChange={(e) => verifyEvidence("certifications", c.name, e.target.checked)}
                              />
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No certifications listed.</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="size-4 text-primary" />
                    <CardTitle className="text-base">Education, Experience & Documents</CardTitle>
                  </div>
                  <CardDescription>Verify underlying records and review uploaded files.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">
                      Education ({profile.education_level})
                    </div>
                    {profile.education.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {profile.education.map((ed) => (
                          <div key={ed.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-foreground">{ed.qualification}</div>
                              <div className="text-muted-foreground">
                                {ed.institution} · {ed.field_of_study}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={ed.verified ? "secondary" : "outline"}
                              disabled={verifyBusy === `education-${ed.id}`}
                              onClick={() => verifyRecord("education", ed.id, !ed.verified)}
                            >
                              {ed.verified ? "Verified" : "Verify"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Legacy education: {profile.education_level} ({profile.field_of_study ?? "No field"})
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">
                      Experience ({profile.experience_years} yrs stated)
                    </div>
                    {profile.experience.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {profile.experience.map((ex) => (
                          <div key={ex.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-foreground">{ex.job_title}</div>
                              <div className="text-muted-foreground">{ex.employer}</div>
                            </div>
                            <Button
                              size="sm"
                              variant={ex.verified ? "secondary" : "outline"}
                              disabled={verifyBusy === `experience-${ex.id}`}
                              onClick={() => verifyRecord("experience", ex.id, !ex.verified)}
                            >
                              {ex.verified ? "Verified" : "Verify"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No structured work history entries.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">
                      Projects ({profile.projects.length})
                    </div>
                    {profile.projects.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {profile.projects.map((proj) => (
                          <div key={proj.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-foreground">{proj.title}</div>
                              <div className="text-muted-foreground truncate">
                                {proj.technologies ?? "No technologies listed"}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={proj.verified ? "secondary" : "outline"}
                              disabled={verifyBusy === `projects-${proj.id}`}
                              onClick={() => verifyRecord("projects", proj.id, !proj.verified)}
                            >
                              {proj.verified ? "Verified" : "Verify"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No project records.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase">Documents</div>
                    {documents.length ? (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {documents.map((doc) => (
                          <div key={doc.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 truncate font-medium">
                              <FileText className="size-3.5 text-primary" />
                              {doc.filename}
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                downloadWithAuth(`/api/documents/${doc.id}/download`, doc.filename).catch((e: Error) =>
                                  onError(e.message)
                                )
                              }
                            >
                              Download
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No documents uploaded.</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
