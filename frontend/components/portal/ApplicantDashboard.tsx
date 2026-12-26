"use client";

import React, { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  FolderGit2,
  GraduationCap,
  KeyRound,
  LogOut,
  ShieldAlert,
  Trash2,
  Upload,
  User as UserIcon,
} from "lucide-react";
import { AnimatedCircularProgressBar } from "@/components/magicui/animated-circular-progress-bar";
import { BlurFade } from "@/components/magicui/blur-fade";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { PasswordDialog } from "@/components/shared/PasswordDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  API_BASE,
  ApplicantProfile,
  Application,
  DocumentItem,
  User,
  Vacancy,
  downloadWithAuth,
  request,
} from "@/app/types";

type Tab = "roles" | "applications" | "profile";

const PIPELINE_STEPS = [
  { key: "submitted", label: "Submitted" },
  { key: "under_review", label: "Review" },
  { key: "evaluation_completed", label: "Evaluated" },
  { key: "interview_scheduled", label: "Interview" },
  { key: "shortlisted", label: "Shortlisted" },
  { key: "offer_made", label: "Offer" },
  { key: "hired", label: "Hired" },
];

function stepIndexForStatus(status: string): number {
  if (status === "interview_completed") return 3;
  const idx = PIPELINE_STEPS.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

export function ApplicantDashboard({
  user,
  vacancies,
  darkMode,
  onToggleDark,
  onSignOut,
  onRefresh,
  onNotice,
  onError,
}: {
  user: User;
  vacancies: Vacancy[];
  darkMode: boolean;
  onToggleDark: () => void;
  onSignOut: () => void;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("roles");
  const [applications, setApplications] = useState<Application[]>([]);
  const [profile, setProfile] = useState<ApplicantProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [passwordModal, setPasswordModal] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const loadApplicantData = useCallback(async () => {
    const [mine, ownProfile] = await Promise.all([
      request<Application[]>("/api/applications/mine"),
      request<ApplicantProfile>("/api/profile"),
    ]);
    setApplications(mine);
    setProfile(ownProfile);
    const docs = await request<DocumentItem[]>(`/api/applicants/${ownProfile.id}/documents`);
    setDocuments(docs);
  }, []);

  useEffect(() => {
    loadApplicantData().catch((e: Error) => onError(e.message));
  }, [loadApplicantData, onError]);

  async function apply(vacancyId: number) {
    setBusyAction(`apply-${vacancyId}`);
    try {
      await request<Application>("/api/applications", {
        method: "POST",
        body: JSON.stringify({ vacancy_id: vacancyId }),
      });
      onNotice("Application submitted. Track its progress in My Applications.");
      await Promise.all([loadApplicantData(), onRefresh()]);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextSkills = String(form.get("skills") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const nextCerts = String(form.get("certifications") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const prevSkills = (profile?.skills ?? []).map((s) => s.name);
    const prevCerts = (profile?.certifications ?? []).map((c) => c.name);
    const evidenceChanged =
      JSON.stringify(nextSkills) !== JSON.stringify(prevSkills) ||
      JSON.stringify(nextCerts) !== JSON.stringify(prevCerts);

    setBusyAction("save-profile");
    try {
      await request("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          full_name: form.get("full_name"),
          email: form.get("email"),
          phone: form.get("phone") || null,
          location: form.get("location") || null,
          summary: form.get("summary") || null,
          education_level: form.get("education_level"),
          field_of_study: form.get("field_of_study") || null,
          experience_years: Number(form.get("experience_years")),
        }),
      });
      if (evidenceChanged) {
        await request("/api/profile/evidence", {
          method: "PATCH",
          body: JSON.stringify({ skills: nextSkills, certifications: nextCerts }),
        });
        onNotice("Profile and evidence saved. Updated skills/certifications await HR verification.");
      } else {
        onNotice("Profile details saved.");
      }
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const formElement = event.currentTarget;
    const file = new FormData(formElement).get("file");
    if (!(file instanceof File) || !file.size) return;

    setBusyAction("upload-doc");
    try {
      const body = new FormData();
      body.append("file", file);
      const token = localStorage.getItem("hr_access_token");
      const response = await fetch(`${API_BASE}/api/applicants/${profile.id}/documents`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail ?? "Upload failed");
      }
      formElement.reset();
      onNotice("Supporting document uploaded.");
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function saveEducation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusyAction("add-edu");
    try {
      await request("/api/profile/education", {
        method: "POST",
        body: JSON.stringify({
          institution: form.get("institution"),
          qualification: form.get("qualification"),
          field_of_study: form.get("field_of_study"),
          start_year: form.get("start_year") ? Number(form.get("start_year")) : null,
          end_year: form.get("end_year") ? Number(form.get("end_year")) : null,
        }),
      });
      formElement.reset();
      onNotice("Education entry added for verification.");
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteRecord(kind: "education" | "experience" | "projects", id: number) {
    setBusyAction(`del-${kind}-${id}`);
    try {
      await request(`/api/profile/${kind}/${id}`, { method: "DELETE" });
      onNotice("Record removed.");
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function saveExperience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const start = String(form.get("start_date") || "");
    const end = String(form.get("end_date") || "");
    setBusyAction("add-exp");
    try {
      await request("/api/profile/experience", {
        method: "POST",
        body: JSON.stringify({
          employer: form.get("employer"),
          job_title: form.get("job_title"),
          description: form.get("description") || null,
          start_date: start ? `${start}T00:00:00Z` : null,
          end_date: end ? `${end}T00:00:00Z` : null,
          relevant: true,
        }),
      });
      formElement.reset();
      onNotice("Experience entry added for verification.");
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusyAction("add-proj");
    try {
      await request("/api/profile/projects", {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          description: form.get("description") || null,
          url: form.get("url") || null,
          technologies: form.get("technologies") || null,
        }),
      });
      formElement.reset();
      onNotice("Project added for verification.");
      await loadApplicantData();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteOwnAccount() {
    setBusyAction("delete-account");
    try {
      await request("/api/profile", { method: "DELETE" });
      setConfirmDeleteAccount(false);
      onSignOut();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyAction(null);
    }
  }

  const completionChecks = [
    { label: "Profile & education level", done: Boolean(profile?.full_name && profile?.education_level !== "unknown") },
    { label: "Skills or certifications", done: Boolean((profile?.skills.length ?? 0) > 0 || (profile?.certifications.length ?? 0) > 0) },
    { label: "Education record", done: Boolean((profile?.education.length ?? 0) > 0) },
    { label: "Experience history", done: Boolean((profile?.experience.length ?? 0) > 0 || (profile?.experience_years ?? 0) > 0) },
    { label: "Supporting document", done: documents.length > 0 },
  ];
  const completionPercent = Math.round(
    (completionChecks.filter((c) => c.done).length / completionChecks.length) * 100
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground">
              P
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight">Peoplewise</div>
              <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Applicant Portal
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl border border-border bg-muted/60 p-1" aria-label="Applicant navigation">
            <button
              type="button"
              onClick={() => setTab("roles")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === "roles" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Briefcase className="size-3.5" />
              Open Roles ({vacancies.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("applications")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === "applications"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ClipboardCheck className="size-3.5" />
              My Applications ({applications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === "profile"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserIcon className="size-3.5" />
              My Profile
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-medium text-muted-foreground sm:inline">{user.full_name}</span>
            <ThemeToggle darkMode={darkMode} onToggle={onToggleDark} />
            <Button variant="outline" size="sm" onClick={() => setPasswordModal(true)}>
              <KeyRound className="size-3.5" />
              Password
            </Button>
            <Button variant="outline" size="icon" onClick={onSignOut} aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Guided Profile Completion Banner with AnimatedCircularProgressBar */}
        <BlurFade>
          <Card className="border-border bg-card">
            <CardContent className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                  Applicant Self-Service
                </div>
                <h1 className="text-[26px] font-semibold tracking-tight text-foreground sm:text-[30px]">
                  Welcome, {user.full_name.split(" ")[0]}
                </h1>
                <p className="max-w-xl text-sm text-muted-foreground">
                  Maintain accurate qualifications, upload supporting evidence, and follow your application stages.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {completionChecks.map((item) => (
                    <Badge key={item.label} variant={item.done ? "success" : "neutral"}>
                      {item.done ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-slate-400" />}
                      {item.label}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4 rounded-xl border border-border bg-muted/40 p-4">
                <AnimatedCircularProgressBar
                  value={completionPercent}
                  gaugePrimaryColor="var(--primary)"
                  gaugeSecondaryColor="var(--border)"
                  className="size-20 text-base"
                />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">Profile Completion</div>
                  <div className="text-xs text-muted-foreground">
                    {completionChecks.filter((c) => c.done).length} of {completionChecks.length} steps ready
                  </div>
                  {completionPercent < 100 && tab !== "profile" && (
                    <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setTab("profile")}>
                      Complete profile →
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </BlurFade>

        {tab === "roles" && (
          <BlurFade delay={0.05} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Available Vacancies</h2>
                <p className="text-sm text-muted-foreground">Apply to active roles matching your experience.</p>
              </div>
              <Badge variant="info">{vacancies.length} active</Badge>
            </div>

            {vacancies.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Briefcase}
                  title="No active vacancies"
                  description="Check back soon for new openings."
                />
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {vacancies.map((vacancy) => {
                  const alreadyApplied = applications.some((a) => a.vacancy_id === vacancy.id);
                  return (
                    <Card key={vacancy.id} className="transition-shadow hover:shadow-md">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex size-10 items-center justify-center rounded-xl bg-accent font-bold text-accent-foreground">
                              {vacancy.title.slice(0, 1).toUpperCase()}
                            </div>
                            <div>
                              <CardTitle>{vacancy.title}</CardTitle>
                              <CardDescription className="mt-1">
                                {vacancy.required_education ? `${vacancy.required_education} · ` : ""}
                                {vacancy.minimum_experience} years minimum experience
                              </CardDescription>
                            </div>
                          </div>
                          <StatusBadge status={vacancy.status} />
                        </div>
                      </CardHeader>
                      <CardContent className="flex items-center justify-between border-t border-border/70 pt-4">
                        <span className="text-xs text-muted-foreground">
                          Prolog-assisted · Human-reviewed hiring
                        </span>
                        <Button
                          size="sm"
                          variant={alreadyApplied ? "secondary" : "default"}
                          disabled={alreadyApplied || busyAction === `apply-${vacancy.id}`}
                          onClick={() => apply(vacancy.id)}
                        >
                          {busyAction === `apply-${vacancy.id}`
                            ? "Applying…"
                            : alreadyApplied
                            ? "Applied"
                            : "Apply now"}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </BlurFade>
        )}

        {tab === "applications" && (
          <BlurFade delay={0.05} className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold">Submitted Applications</h2>
              <p className="text-sm text-muted-foreground">
                Track progress across recruiter review, interviews, and final decisions.
              </p>
            </div>
            {applications.length === 0 ? (
              <Card>
                <EmptyState
                  icon={ClipboardCheck}
                  title="No applications submitted yet"
                  description="Browse open roles and submit your profile to start tracking progress."
                  action={
                    <Button size="sm" onClick={() => setTab("roles")}>
                      Browse Open Roles
                    </Button>
                  }
                />
              </Card>
            ) : (
              applications.map((application) => {
                const terminalNegative = ["not_selected", "withdrawn"].includes(application.status);
                const currentIdx = stepIndexForStatus(application.status);
                return (
                  <Card key={application.id}>
                    <CardHeader className="pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <CardTitle>{application.vacancy_title}</CardTitle>
                          <CardDescription className="mt-1">
                            Submitted {new Date(application.submitted_at).toLocaleDateString()}
                          </CardDescription>
                        </div>
                        <StatusBadge status={application.status} />
                      </div>
                    </CardHeader>
                    <CardContent>
                      {terminalNegative ? (
                        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                          Application closed with status{" "}
                          <strong className="text-foreground capitalize">
                            {application.status.replaceAll("_", " ")}
                          </strong>
                          .
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                          {PIPELINE_STEPS.map((step, index) => {
                            const reached = index <= currentIdx;
                            const isCurrent = index === currentIdx;
                            return (
                              <div key={step.key} className="flex flex-col items-start gap-1.5 sm:items-center">
                                <div
                                  className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                                    reached
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-muted text-muted-foreground"
                                  }`}
                                >
                                  {reached ? <Check className="size-3.5" /> : index + 1}
                                </div>
                                <span
                                  className={`text-[11px] font-medium sm:text-center ${
                                    isCurrent ? "text-primary font-semibold" : reached ? "text-foreground" : "text-muted-foreground"
                                  }`}
                                >
                                  {step.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </BlurFade>
        )}

        {tab === "profile" && (
          <BlurFade delay={0.05} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Core Profile & Evidence</CardTitle>
                <CardDescription>
                  Only job-related qualifications are evaluated. New skills/certifications start unverified until HR checks them.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <form key={profile?.email ?? "loading"} onSubmit={saveProfile} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Full name</span>
                      <Input name="full_name" required defaultValue={profile?.full_name} />
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Email</span>
                      <Input name="email" type="email" required defaultValue={profile?.email} />
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Phone</span>
                      <Input name="phone" defaultValue={profile?.phone ?? ""} />
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Location</span>
                      <Input name="location" defaultValue={profile?.location ?? ""} />
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Highest education</span>
                      <Select name="education_level" defaultValue={profile?.education_level ?? "unknown"}>
                        <option value="unknown">Not provided</option>
                        <option value="diploma">Diploma</option>
                        <option value="bachelor">Bachelor</option>
                        <option value="master">Master</option>
                        <option value="phd">PhD</option>
                      </Select>
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>Relevant experience (years)</span>
                      <Input
                        name="experience_years"
                        type="number"
                        min="0"
                        max="80"
                        step="0.1"
                        defaultValue={profile?.experience_years ?? 0}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1.5 text-sm font-medium">
                    <span>Field of study</span>
                    <Input name="field_of_study" defaultValue={profile?.field_of_study ?? ""} />
                  </label>

                  <label className="block space-y-1.5 text-sm font-medium">
                    <span>Profile summary</span>
                    <Textarea name="summary" rows={3} defaultValue={profile?.summary ?? ""} />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>
                        Skills <span className="text-xs font-normal text-muted-foreground">(comma separated)</span>
                      </span>
                      <Input name="skills" defaultValue={profile?.skills.map((s) => s.name).join(", ") ?? ""} />
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>
                        Certifications <span className="text-xs font-normal text-muted-foreground">(comma separated)</span>
                      </span>
                      <Input
                        name="certifications"
                        defaultValue={profile?.certifications.map((s) => s.name).join(", ") ?? ""}
                      />
                    </label>
                  </div>

                  <Button type="submit" disabled={busyAction === "save-profile"}>
                    {busyAction === "save-profile" ? "Saving…" : "Save profile & evidence"}
                  </Button>
                </form>

                <div className="border-t border-border pt-6">
                  <form onSubmit={uploadDocument} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <label className="block flex-1 space-y-1.5 text-sm font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="size-4 text-primary" />
                        Supporting document (PDF, DOCX, TXT · max 5 MB)
                      </span>
                      <Input type="file" name="file" accept=".pdf,.docx,.txt" required className="h-auto py-1.5" />
                    </label>
                    <Button type="submit" variant="secondary" disabled={busyAction === "upload-doc"}>
                      <Upload className="size-4" />
                      {busyAction === "upload-doc" ? "Uploading…" : "Upload document"}
                    </Button>
                  </form>

                  {documents.length > 0 && (
                    <div className="mt-4 divide-y divide-border rounded-xl border border-border">
                      {documents.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{doc.filename}</div>
                            <div className="text-xs text-muted-foreground">
                              {Math.ceil(doc.size_bytes / 1024)} KB · Uploaded{" "}
                              {new Date(doc.uploaded_at).toLocaleDateString()}
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              downloadWithAuth(`/api/documents/${doc.id}/download`, doc.filename).catch((e: Error) =>
                                onError(e.message)
                              )
                            }
                          >
                            <Download className="size-3.5" />
                            Download
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <GraduationCap className="size-4 text-primary" />
                    <CardTitle>Education</CardTitle>
                  </div>
                  <CardDescription>Add qualifications for HR verification.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={saveEducation} className="space-y-3">
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Institution</span>
                      <Input name="institution" required />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Qualification</span>
                        <Input name="qualification" required placeholder="Bachelor of Science" />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Field of study</span>
                        <Input name="field_of_study" required />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Start year</span>
                        <Input name="start_year" type="number" min="1950" max="2100" />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>End year</span>
                        <Input name="end_year" type="number" min="1950" max="2100" />
                      </label>
                    </div>
                    <Button type="submit" size="sm" disabled={busyAction === "add-edu"}>
                      {busyAction === "add-edu" ? "Adding…" : "Add education"}
                    </Button>
                  </form>

                  <div className="divide-y divide-border">
                    {profile?.education.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">{item.qualification}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.institution} · {item.field_of_study} · {item.end_year ?? "In progress"}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={item.verified ? "verified" : "pending"} />
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Delete ${item.qualification}`}
                            disabled={busyAction === `del-education-${item.id}`}
                            onClick={() => deleteRecord("education", item.id)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Briefcase className="size-4 text-primary" />
                    <CardTitle>Experience</CardTitle>
                  </div>
                  <CardDescription>Add relevant work history.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={saveExperience} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Employer</span>
                        <Input name="employer" required />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Job title</span>
                        <Input name="job_title" required />
                      </label>
                    </div>
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Description</span>
                      <Input name="description" />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Start date</span>
                        <Input name="start_date" type="date" />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>End date</span>
                        <Input name="end_date" type="date" />
                      </label>
                    </div>
                    <Button type="submit" size="sm" disabled={busyAction === "add-exp"}>
                      {busyAction === "add-exp" ? "Adding…" : "Add experience"}
                    </Button>
                  </form>

                  <div className="divide-y divide-border">
                    {profile?.experience.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">{item.job_title}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.employer}
                            {item.relevant ? " · Relevant" : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={item.verified ? "verified" : "pending"} />
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Delete ${item.job_title}`}
                            disabled={busyAction === `del-experience-${item.id}`}
                            onClick={() => deleteRecord("experience", item.id)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <FolderGit2 className="size-4 text-primary" />
                  <CardTitle>Projects & Portfolio</CardTitle>
                </div>
                <CardDescription>Share job-related work samples or repository links.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={saveProject} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Project title</span>
                      <Input name="title" required />
                    </label>
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Portfolio URL</span>
                      <Input name="url" type="url" placeholder="https://…" />
                    </label>
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Technologies</span>
                      <Input name="technologies" placeholder="Python, SQL" />
                    </label>
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Description</span>
                      <Input name="description" />
                    </label>
                  </div>
                  <Button type="submit" size="sm" disabled={busyAction === "add-proj"}>
                    {busyAction === "add-proj" ? "Adding…" : "Add project"}
                  </Button>
                </form>

                <div className="divide-y divide-border">
                  {profile?.projects.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{item.title}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {item.technologies}
                          {item.url ? ` · ${item.url}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={item.verified ? "verified" : "pending"} />
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Delete ${item.title}`}
                          disabled={busyAction === `del-projects-${item.id}`}
                          onClick={() => deleteRecord("projects", item.id)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border-red-200 dark:border-red-900/50">
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 size-5 text-destructive" />
                  <div>
                    <div className="text-sm font-semibold">Delete applicant account</div>
                    <p className="text-xs text-muted-foreground">
                      Permanently remove your profile, applications, and uploaded documents.
                    </p>
                  </div>
                </div>
                <Button variant="destructive" size="sm" onClick={() => setConfirmDeleteAccount(true)}>
                  Delete account
                </Button>
              </CardContent>
            </Card>
          </BlurFade>
        )}

        <div className="flex items-center gap-2 rounded-xl border border-border bg-accent/60 px-4 py-3 text-xs font-medium text-accent-foreground">
          <CheckCircle2 className="size-4 shrink-0 text-primary" />
          <span>Recruitment scores support human review. The system does not make automated hiring decisions.</span>
        </div>
      </div>

      {passwordModal && (
        <PasswordDialog onClose={() => setPasswordModal(false)} onSuccess={onNotice} onError={onError} />
      )}

      {confirmDeleteAccount && (
        <ConfirmDialog
          title="Delete applicant account"
          message="This will permanently delete your applicant account, profile records, and uploaded documents. This cannot be undone."
          confirmLabel="Delete permanently"
          danger
          busy={busyAction === "delete-account"}
          onConfirm={deleteOwnAccount}
          onCancel={() => setConfirmDeleteAccount(false)}
        />
      )}
    </main>
  );
}
