"use client";

import React, { DragEvent, FormEvent, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  FileUp,
  FolderGit2,
  GraduationCap,
  Send,
  User as UserIcon,
} from "lucide-react";
import { API_BASE, Vacancy } from "@/app/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type GuestConfirmation = {
  reference_code: string;
  application_id: number;
  vacancy_title: string;
  status: string;
  submitted_at: string;
  document: { filename: string; size_bytes: number };
};

const STEPS = [
  { id: 1, title: "Candidate Info", icon: UserIcon },
  { id: 2, title: "Qualifications", icon: GraduationCap },
  { id: 3, title: "CV & Submit", icon: FileUp },
] as const;

export function GuestApplicationModal({
  vacancies,
  initialVacancyId,
  onClose,
}: {
  vacancies: Vacancy[];
  initialVacancyId: number;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vacancyId, setVacancyId] = useState<number>(initialVacancyId);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmation, setConfirmation] = useState<GuestConfirmation | null>(null);

  const selectedVacancy = vacancies.find((v) => v.id === vacancyId) ?? vacancies[0];

  function handleFileSelected(file: File | null) {
    setError("");
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setError("Only PDF or DOCX CV files are accepted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("CV file exceeds the 5 MB size limit.");
      return;
    }
    setSelectedFile(file);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFileSelected(file);
  }

  function validateStep1(): boolean {
    if (!formRef.current) return true;
    const form = new FormData(formRef.current);
    const fullName = String(form.get("full_name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    if (fullName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      setStep(1);
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      setStep(1);
      return false;
    }
    return true;
  }

  function validateStep2(): boolean {
    if (!formRef.current) return true;
    const form = new FormData(formRef.current);
    const institution = String(form.get("edu_institution") ?? "").trim();
    const qualification = String(form.get("edu_qualification") ?? "").trim();
    const eduField = String(form.get("edu_field") ?? "").trim();
    if ((institution || qualification || eduField) && !(institution && qualification && eduField)) {
      setError("Please fill in Institution, Qualification, and Field of study for the education record.");
      setStep(2);
      return false;
    }
    const employer = String(form.get("exp_employer") ?? "").trim();
    const jobTitle = String(form.get("exp_title") ?? "").trim();
    if ((employer || jobTitle) && !(employer && jobTitle)) {
      setError("Please fill in both Employer and Job title for the experience record.");
      setStep(2);
      return false;
    }
    return true;
  }

  function goToStep(next: 1 | 2 | 3) {
    setError("");
    if (next > 1 && !validateStep1()) return;
    if (next > 2 && !validateStep2()) return;
    setStep(next);
  }

  async function copyReference(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!validateStep1() || !validateStep2()) return;

    const form = new FormData(event.currentTarget);
    const inputFile = form.get("cv");
    const cvFile = selectedFile ?? (inputFile instanceof File && inputFile.size > 0 ? inputFile : null);
    if (!cvFile || cvFile.size === 0) {
      setStep(3);
      setError("Please attach your CV as a PDF or DOCX file.");
      return;
    }

    setBusy(true);
    const splitList = (raw: FormDataEntryValue | null) =>
      String(raw ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const institution = String(form.get("edu_institution") ?? "").trim();
    const qualification = String(form.get("edu_qualification") ?? "").trim();
    const eduField = String(form.get("edu_field") ?? "").trim();
    const educations =
      institution && qualification && eduField
        ? [{ institution, qualification, field_of_study: eduField, start_year: null, end_year: null }]
        : [];

    const employer = String(form.get("exp_employer") ?? "").trim();
    const jobTitle = String(form.get("exp_title") ?? "").trim();
    const experiences =
      employer && jobTitle
        ? [
            {
              employer,
              job_title: jobTitle,
              start_date: form.get("exp_start_date") ? `${form.get("exp_start_date")}T00:00:00Z` : null,
              end_date: form.get("exp_end_date") ? `${form.get("exp_end_date")}T00:00:00Z` : null,
              relevant: true,
            },
          ]
        : [];

    const projectTitle = String(form.get("proj_title") ?? "").trim();
    const projects = projectTitle
      ? [
          {
            title: projectTitle,
            technologies: String(form.get("proj_technologies") ?? "").trim() || null,
            url: String(form.get("proj_url") ?? "").trim() || null,
            description: null,
          },
        ]
      : [];

    const payload = {
      vacancy_id: vacancyId,
      full_name: String(form.get("full_name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      location: String(form.get("location") ?? ""),
      summary: String(form.get("summary") ?? ""),
      education_level: String(form.get("education_level") ?? "unknown"),
      field_of_study: String(form.get("field_of_study") ?? ""),
      experience_years: Number(form.get("experience_years") ?? 0),
      cover_note: String(form.get("cover_note") ?? ""),
      skills: splitList(form.get("skills")),
      certifications: splitList(form.get("certifications")),
      educations,
      experiences,
      projects,
    };

    const body = new FormData();
    body.append("payload", JSON.stringify(payload));
    body.append("cv", cvFile);

    try {
      const response = await fetch(`${API_BASE}/api/public/applications`, { method: "POST", body });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const detail =
          typeof errBody.detail === "string"
            ? errBody.detail
            : Array.isArray(errBody.detail)
            ? errBody.detail
                .map((d: { msg?: string }) => d.msg)
                .filter(Boolean)
                .join("; ") || "Unable to submit application"
            : "Unable to submit application";
        throw new Error(detail);
      }
      const result = (await response.json()) as GuestConfirmation;
      setConfirmation(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      wide
      eyebrow="Public Careers Portal · No Account Required"
      title={confirmation ? "Application Submitted" : "Apply as Guest"}
      subtitle={
        confirmation
          ? "Your application and CV are stored securely for HR review."
          : "Complete the 3 steps below. HR verifies qualifications before final Prolog scoring."
      }
      onClose={onClose}
    >
      {confirmation ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-base font-semibold">
                <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
                Received for {confirmation.vacancy_title}
              </div>
              <Badge variant="success">Status: {confirmation.status}</Badge>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-white/80 px-4 py-3 dark:border-emerald-800/60 dark:bg-slate-950/60">
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Application Reference Code
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold tracking-tight text-foreground">
                  {confirmation.reference_code}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyReference(confirmation.reference_code)}
              >
                {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                {copied ? "Copied" : "Copy code"}
              </Button>
            </div>

            <div className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-white/60 px-3 py-2 dark:bg-slate-950/40">
                <span className="text-muted-foreground">Uploaded CV:</span>{" "}
                <span className="font-semibold text-foreground">{confirmation.document.filename}</span>
              </div>
              <div className="rounded-lg bg-white/60 px-3 py-2 dark:bg-slate-950/40">
                <span className="text-muted-foreground">Submitted:</span>{" "}
                <span className="font-semibold text-foreground">
                  {new Date(confirmation.submitted_at).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Return to Careers Portal
            </Button>
          </div>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate className="space-y-5">
          {/* Interactive Stepper */}
          <nav aria-label="Application steps" className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/40 p-1.5">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              const completed = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(s.id)}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-card text-foreground shadow-xs ring-1 ring-border"
                      : completed
                      ? "text-emerald-700 hover:bg-card/60 dark:text-emerald-400"
                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full text-[11px]",
                      active
                        ? "bg-primary text-primary-foreground"
                        : completed
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {completed ? <Check className="size-3" /> : <Icon className="size-3" />}
                  </span>
                  <span className="hidden sm:inline">{s.title}</span>
                  <span className="sm:hidden">Step {s.id}</span>
                </button>
              );
            })}
          </nav>

          {error && (
            <div
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/70 dark:text-red-200"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* Step 1: Candidate Info */}
          <div className={step === 1 ? "space-y-4" : "hidden"}>
            <div className="rounded-xl border border-border bg-muted/30 p-3.5">
              <label className="block space-y-1.5 text-xs font-semibold text-foreground">
                <span>Target Position</span>
                <Select
                  aria-label="Target Position"
                  value={vacancyId}
                  onChange={(e) => setVacancyId(Number(e.target.value))}
                >
                  {vacancies.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.minimum_experience} yrs exp)
                    </option>
                  ))}
                </Select>
              </label>
              {selectedVacancy && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  {selectedVacancy.required_education && (
                    <Badge variant="outline">Min: {selectedVacancy.required_education}</Badge>
                  )}
                  <Badge variant="outline">{selectedVacancy.minimum_experience}+ yrs exp</Badge>
                  {selectedVacancy.education_field && (
                    <Badge variant="outline">{selectedVacancy.education_field}</Badge>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Full name *</span>
                <Input name="full_name" placeholder="Alex Morgan" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Email address *</span>
                <Input name="email" type="email" placeholder="alex@example.com" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Phone</span>
                <Input name="phone" placeholder="+1 555 0100" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Location</span>
                <Input name="location" placeholder="City, Country" />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs font-medium text-foreground">
              <span>Professional summary (optional)</span>
              <Textarea name="summary" rows={2} placeholder="Brief overview of your background and core strengths…" />
            </label>
          </div>

          {/* Step 2: Qualifications, Experience, Skills & Projects */}
          <div className={step === 2 ? "space-y-4" : "hidden"}>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Highest education</span>
                <Select name="education_level" defaultValue="bachelor">
                  <option value="diploma">Diploma</option>
                  <option value="bachelor">Bachelor</option>
                  <option value="master">Master</option>
                  <option value="phd">PhD</option>
                  <option value="unknown">Other / Unknown</option>
                </Select>
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Field of study</span>
                <Input name="field_of_study" placeholder="Computer Science" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Relevant experience (yrs)</span>
                <Input name="experience_years" type="number" min={0} max={80} step="0.5" defaultValue={0} />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span>Skills (comma-separated)</span>
                <Input name="skills" placeholder="Python, PostgreSQL, Docker" />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-foreground">
                <span className="inline-flex items-center gap-1">
                  <Award className="size-3.5 text-primary" />
                  Certifications (comma-separated)
                </span>
                <Input name="certifications" placeholder="AWS Cloud Practitioner" />
              </label>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <GraduationCap className="size-3.5 text-primary" />
                Formal Education Record (optional)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <Input name="edu_institution" aria-label="Education institution" placeholder="Institution" />
                <Input
                  name="edu_qualification"
                  aria-label="Education qualification"
                  placeholder="Qualification (e.g. B.Sc. CS)"
                />
                <Input name="edu_field" aria-label="Education field of study" placeholder="Field of study" />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Briefcase className="size-3.5 text-primary" />
                Work Experience Record (optional)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Input name="exp_employer" aria-label="Experience employer" placeholder="Employer" />
                <Input name="exp_title" aria-label="Experience job title" placeholder="Job title" />
                <Input name="exp_start_date" type="date" aria-label="Experience start date" />
                <Input name="exp_end_date" type="date" aria-label="Experience end date" />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <FolderGit2 className="size-3.5 text-primary" />
                Project Record (optional)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <Input name="proj_title" aria-label="Project title" placeholder="Project title" />
                <Input name="proj_technologies" aria-label="Project technologies" placeholder="Technologies used" />
                <Input name="proj_url" aria-label="Project URL" placeholder="https://..." />
              </div>
            </div>
          </div>

          {/* Step 3: Cover Note & CV Upload */}
          <div className={step === 3 ? "space-y-4" : "hidden"}>
            <label className="block space-y-1.5 text-xs font-medium text-foreground">
              <span>Cover note</span>
              <Textarea
                name="cover_note"
                rows={3}
                placeholder="Highlight relevant experience, certifications, or project work for the hiring team…"
              />
            </label>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-foreground">CV / Resume (PDF or DOCX, max 5 MB) *</div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors cursor-pointer",
                  dragActive
                    ? "border-primary bg-accent/60"
                    : selectedFile
                    ? "border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/20"
                    : "border-border bg-muted/30 hover:border-primary/60 hover:bg-muted/50"
                )}
              >
                <input
                  ref={fileInputRef}
                  name="cv"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
                />
                {selectedFile ? (
                  <>
                    <FileCheck2 className="size-8 text-emerald-600 dark:text-emerald-400" />
                    <div className="mt-2 text-sm font-semibold text-foreground">{selectedFile.name}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {Math.max(1, Math.ceil(selectedFile.size / 1024))} KB · Click or drop to replace
                    </div>
                  </>
                ) : (
                  <>
                    <FileUp className="size-8 text-primary" />
                    <div className="mt-2 text-sm font-semibold text-foreground">
                      Drop your CV here, or click to browse
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">Accepted formats: .pdf, .docx (up to 5 MB)</div>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              Your CV is stored privately and accessible only to authorized Peoplewise HR staff. Submitted credentials
              start as unverified until HR review.
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex items-center gap-2">
              {step > 1 && (
                <Button type="button" variant="outline" onClick={() => goToStep((step - 1) as 1 | 2)} disabled={busy}>
                  <ArrowLeft className="size-3.5" />
                  Back
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
                Cancel
              </Button>
            </div>

            {step < 3 ? (
              <Button type="button" onClick={() => goToStep((step + 1) as 2 | 3)}>
                Continue
                <ArrowRight className="size-3.5" />
              </Button>
            ) : (
              <Button type="submit" disabled={busy}>
                <Send className="size-3.5" />
                {busy ? "Submitting…" : "Submit Application"}
              </Button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}
