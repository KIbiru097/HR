"use client";

import React, { FormEvent, useState } from "react";
import { CheckCircle2, FileUp, Send } from "lucide-react";
import { API_BASE, Vacancy } from "@/app/types";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type GuestConfirmation = {
  reference_code: string;
  application_id: number;
  vacancy_title: string;
  status: string;
  submitted_at: string;
  document: { filename: string; size_bytes: number };
};

export function GuestApplicationModal({
  vacancies,
  initialVacancyId,
  onClose,
}: {
  vacancies: Vacancy[];
  initialVacancyId: number;
  onClose: () => void;
}) {
  const [vacancyId, setVacancyId] = useState<number>(initialVacancyId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<GuestConfirmation | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const cvFile = form.get("cv");
    if (!(cvFile instanceof File) || cvFile.size === 0) {
      setError("Please attach your CV as a PDF or DOCX file.");
      setBusy(false);
      return;
    }

    const splitList = (raw: FormDataEntryValue | null) =>
      String(raw ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const institution = String(form.get("edu_institution") ?? "").trim();
    const qualification = String(form.get("edu_qualification") ?? "").trim();
    const eduField = String(form.get("edu_field") ?? "").trim();
    if ((institution || qualification || eduField) && !(institution && qualification && eduField)) {
      setError("Please fill in Institution, Qualification, and Field of study for the education record.");
      setBusy(false);
      return;
    }
    const educations =
      institution && qualification && eduField
        ? [
            {
              institution,
              qualification,
              field_of_study: eduField,
              start_year: form.get("edu_start_year") ? Number(form.get("edu_start_year")) : null,
              end_year: form.get("edu_end_year") ? Number(form.get("edu_end_year")) : null,
            },
          ]
        : [];

    const employer = String(form.get("exp_employer") ?? "").trim();
    const jobTitle = String(form.get("exp_title") ?? "").trim();
    if ((employer || jobTitle) && !(employer && jobTitle)) {
      setError("Please fill in both Employer and Job title for the experience record.");
      setBusy(false);
      return;
    }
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
            description: String(form.get("proj_description") ?? "").trim() || null,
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
      const response = await fetch(`${API_BASE}/api/public/applications`, {
        method: "POST",
        body,
      });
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
      eyebrow="Public Careers Portal"
      title={confirmation ? "Application Submitted" : "Apply as Guest"}
      subtitle={
        confirmation
          ? "Save your reference code for HR correspondence."
          : "Submit your qualifications and CV without creating an account. HR will verify credentials before scoring."
      }
      onClose={onClose}
    >
      {confirmation ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-100">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2 className="size-4" />
              Application received for {confirmation.vacancy_title}
            </div>
            <div className="mt-2 grid gap-1.5 text-xs">
              <div>
                <span className="font-semibold">Reference Code:</span>{" "}
                <span className="font-mono font-bold">{confirmation.reference_code}</span>
              </div>
              <div>
                <span className="font-semibold">Status:</span> {confirmation.status}
              </div>
              <div>
                <span className="font-semibold">CV Uploaded:</span> {confirmation.document.filename}
              </div>
              <div>
                <span className="font-semibold">Submitted At:</span>{" "}
                {new Date(confirmation.submitted_at).toLocaleString()}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          {error && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/70 dark:text-red-200"
              role="alert"
            >
              {error}
            </div>
          )}

          <label className="block space-y-1.5 text-sm font-medium">
            <span>Position</span>
            <select
              value={vacancyId}
              onChange={(e) => setVacancyId(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {vacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({v.minimum_experience} yrs exp)
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">
              <span>Full name *</span>
              <Input name="full_name" required minLength={2} placeholder="Alex Morgan" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Email address *</span>
              <Input name="email" type="email" required placeholder="alex@example.com" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Phone</span>
              <Input name="phone" placeholder="+1 555 0100" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Location</span>
              <Input name="location" placeholder="City, Country" />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs font-medium">
              <span>Highest education</span>
              <select
                name="education_level"
                defaultValue="bachelor"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="diploma">Diploma</option>
                <option value="bachelor">Bachelor</option>
                <option value="master">Master</option>
                <option value="phd">PhD</option>
                <option value="unknown">Other / Unknown</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Field of study</span>
              <Input name="field_of_study" placeholder="Computer Science" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Total relevant experience (yrs)</span>
              <Input name="experience_years" type="number" min={0} max={80} step="0.5" defaultValue={0} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">
              <span>Skills (comma-separated)</span>
              <Input name="skills" placeholder="Python, PostgreSQL, Docker" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Certifications (comma-separated)</span>
              <Input name="certifications" placeholder="AWS Cloud Practitioner" />
            </label>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
            <div className="text-xs font-semibold text-foreground">Education Record (optional)</div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <Input name="edu_institution" placeholder="Institution" />
              <Input name="edu_qualification" placeholder="Qualification (e.g. B.Sc. CS)" />
              <Input name="edu_field" placeholder="Field of study" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
            <div className="text-xs font-semibold text-foreground">Work Experience Record (optional)</div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Input name="exp_employer" placeholder="Employer" />
              <Input name="exp_title" placeholder="Job title" />
              <Input name="exp_start_date" type="date" aria-label="Experience start date" />
              <Input name="exp_end_date" type="date" aria-label="Experience end date" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
            <div className="text-xs font-semibold text-foreground">Project Record (optional)</div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <Input name="proj_title" placeholder="Project title" />
              <Input name="proj_technologies" placeholder="Technologies used" />
              <Input name="proj_url" placeholder="https://..." />
            </div>
          </div>

          <label className="block space-y-1 text-xs font-medium">
            <span>Cover note / summary</span>
            <textarea
              name="cover_note"
              rows={2}
              placeholder="Briefly describe your fit for this role…"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium">
            <span className="flex items-center gap-1.5">
              <FileUp className="size-3.5 text-primary" />
              CV / Resume (PDF or DOCX, max 5 MB) *
            </span>
            <Input
              name="cv"
              type="file"
              required
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Send className="size-3.5" />
              {busy ? "Submitting…" : "Submit Application"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
