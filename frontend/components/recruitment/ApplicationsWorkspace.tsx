"use client";

import React, { FormEvent, useMemo, useState } from "react";
import { Calendar, CheckCircle2, ClipboardList, History, Search, Sparkles, UserCheck, XCircle } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Application, DecisionRecord, InterviewRecord, RecruiterNote, Vacancy, request } from "@/app/types";

export function ApplicationsWorkspace({
  applications,
  vacancies,
  anonymized,
  busyKey,
  onUpdateStatus,
  onInspectCandidate,
  onOpenHistory,
  onOpenInterview,
  onOpenDecision,
}: {
  applications: Application[];
  vacancies: Vacancy[];
  anonymized: boolean;
  busyKey: string | null;
  onUpdateStatus: (applicationId: number, status: string) => Promise<void>;
  onInspectCandidate: (applicantId: number, vacancyId: number) => void;
  onOpenHistory: (application: Application) => void;
  onOpenInterview: (application: Application) => void;
  onOpenDecision: (application: Application, decision: "offer_made" | "hired" | "not_selected") => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [vacancyFilter, setVacancyFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (stageFilter !== "all" && app.status !== stageFilter) return false;
      if (vacancyFilter !== "all" && String(app.vacancy_id) !== vacancyFilter) return false;
      if (q) {
        const name = anonymized ? `candidate #${app.applicant_id}` : app.applicant_name.toLowerCase();
        if (!name.includes(q) && !app.vacancy_title.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [applications, stageFilter, vacancyFilter, searchQuery, anonymized]);

  return (
    <div className="space-y-4">
      <FilterBar
        left={
          <>
            <div className="relative w-64 max-w-full">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search applicant or role…"
                className="pl-9"
                aria-label="Search applications"
              />
            </div>

            <Select
              aria-label="Filter by stage"
              className="w-48"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
            >
              <option value="all">All pipeline stages</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under review</option>
              <option value="evaluation_completed">Evaluation completed</option>
              <option value="interview_scheduled">Interview scheduled</option>
              <option value="interview_completed">Interview completed</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="offer_made">Offer made</option>
              <option value="hired">Hired</option>
              <option value="not_selected">Not selected</option>
            </Select>

            <Select
              aria-label="Filter by vacancy"
              className="w-52"
              value={vacancyFilter}
              onChange={(e) => setVacancyFilter(e.target.value)}
            >
              <option value="all">All vacancies</option>
              {vacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </Select>
          </>
        }
        right={
          <span className="text-xs font-medium text-muted-foreground">
            Showing {filtered.length} of {applications.length} application(s)
          </span>
        }
      />

      {filtered.length > 0 ? (
        <DataTable maxHeightClass="max-h-[640px]">
          <TableHeader sticky>
            <TableRow>
              <TableHead>Applicant</TableHead>
              <TableHead>Vacancy</TableHead>
              <TableHead>Submitted</TableHead>
              <TableHead>Current Stage</TableHead>
              <TableHead>Update Stage</TableHead>
              <TableHead className="text-right">Review Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((app) => {
              const locked = ["hired", "not_selected", "withdrawn"].includes(app.status);
              const displayName = anonymized ? `Candidate #${app.applicant_id}` : app.applicant_name;

              return (
                <TableRow key={app.id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => onInspectCandidate(app.applicant_id, app.vacancy_id)}
                      className="text-left font-semibold text-foreground hover:text-primary hover:underline cursor-pointer"
                    >
                      {displayName}
                    </button>
                    {app.cover_note && (
                      <div className="max-w-xs truncate text-xs text-muted-foreground" title={app.cover_note}>
                        {app.cover_note}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{app.vacancy_title}</TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {new Date(app.submitted_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={app.status} />
                  </TableCell>
                  <TableCell>
                    <Select
                      aria-label={`Status for ${displayName}`}
                      className="h-8 w-44 text-xs"
                      value={app.status}
                      disabled={locked || busyKey === `status-${app.id}`}
                      onChange={(e) => onUpdateStatus(app.id, e.target.value)}
                    >
                      <option value="submitted">Submitted</option>
                      <option value="under_review">Under review</option>
                      <option value="evaluation_completed">Evaluation completed</option>
                      <option value="interview_scheduled">Interview scheduled</option>
                      <option value="interview_completed">Interview completed</option>
                      <option value="shortlisted">Shortlisted</option>
                      {(locked || app.status === "offer_made") && (
                        <option value={app.status} disabled={app.status === "offer_made"}>
                          {app.status.replaceAll("_", " ")}
                        </option>
                      )}
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Open evaluation workspace"
                        onClick={() => onInspectCandidate(app.applicant_id, app.vacancy_id)}
                      >
                        <Sparkles className="size-3.5" />
                        Evaluate
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => onOpenHistory(app)}>
                        <History className="size-3.5" />
                        History
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={locked}
                        onClick={() => onOpenInterview(app)}
                      >
                        <Calendar className="size-3.5" />
                        Interview
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={app.status === "offer_made" || app.status === "hired"}
                        onClick={() => onOpenDecision(app, "offer_made")}
                      >
                        <UserCheck className="size-3.5" />
                        Offer
                      </Button>
                      <Button
                        size="sm"
                        disabled={app.status === "hired"}
                        onClick={() => onOpenDecision(app, "hired")}
                      >
                        <CheckCircle2 className="size-3.5" />
                        Hire
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={app.status === "not_selected"}
                        onClick={() => onOpenDecision(app, "not_selected")}
                      >
                        <XCircle className="size-3.5" />
                        Decline
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </DataTable>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No matching applications"
          description="Try clearing the stage, role, or search filters."
        />
      )}
    </div>
  );
}

export function ScheduleInterviewDialog({
  application,
  anonymized = false,
  onClose,
  onScheduled,
  onError,
}: {
  application: Application;
  anonymized?: boolean;
  onClose: () => void;
  onScheduled: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const displayName = anonymized ? `Candidate #${application.applicant_id}` : application.applicant_name;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const when = new Date(String(form.get("scheduled_at") ?? ""));
    if (Number.isNaN(when.getTime())) {
      onError("Enter a valid date and time.");
      return;
    }
    const notes = String(form.get("notes") ?? "").trim();
    setBusy(true);
    try {
      await request(`/api/applications/${application.id}/interviews`, {
        method: "POST",
        body: JSON.stringify({ scheduled_at: when.toISOString(), notes: notes || null }),
      });
      onClose();
      await onScheduled();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={displayName}
      eyebrow="Interview Scheduling"
      subtitle={application.vacancy_title}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Date & time</span>
          <Input name="scheduled_at" type="datetime-local" required />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Notes</span>
          <Input name="notes" placeholder="Interview format or focus areas" />
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Scheduling…" : "Schedule interview"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function DecisionDialog({
  application,
  decision,
  anonymized = false,
  onClose,
  onRecorded,
  onError,
}: {
  application: Application;
  decision: "offer_made" | "hired" | "not_selected";
  anonymized?: boolean;
  onClose: () => void;
  onRecorded: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const displayName = anonymized ? `Candidate #${application.applicant_id}` : application.applicant_name;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (reason.length < 5) {
      onError("Please enter a reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    try {
      await request(`/api/applications/${application.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, reason }),
      });
      onClose();
      await onRecorded();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`${decision.replaceAll("_", " ")} · ${displayName}`}
      eyebrow="Human Decision"
      subtitle={application.vacancy_title}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Peoplewise assists with Prolog reasoning, but all hiring outcomes require explicit human HR accountability.
        </p>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Documented reason (min 5 characters)</span>
          <Textarea
            name="reason"
            required
            minLength={5}
            rows={3}
            placeholder="Explain the job-related rationale for this decision"
          />
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant={decision === "not_selected" ? "destructive" : "default"} disabled={busy}>
            {busy ? "Recording…" : "Confirm decision"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ApplicationHistoryDialog({
  application,
  interviews,
  decisions,
  notes,
  anonymized = false,
  onClose,
  onReloadHistory,
  onRefresh,
  onError,
}: {
  application: Application;
  interviews: InterviewRecord[];
  decisions: DecisionRecord[];
  notes: RecruiterNote[];
  anonymized?: boolean;
  onClose: () => void;
  onReloadHistory: (app: Application) => Promise<void>;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const displayName = anonymized ? `Candidate #${application.applicant_id}` : application.applicant_name;

  async function updateInterviewOutcome(interviewId: number, outcome: "completed" | "cancelled") {
    setBusyKey(`int-${interviewId}`);
    try {
      await request(`/api/applications/${application.id}/interviews/${interviewId}?outcome=${outcome}`, {
        method: "PATCH",
      });
      await Promise.all([onReloadHistory(application), onRefresh()]);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = String(new FormData(formElement).get("body") ?? "").trim();
    if (!body) return;
    setBusyKey("note");
    try {
      await request(`/api/applications/${application.id}/notes`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      formElement.reset();
      await onReloadHistory(application);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <Dialog
      title={displayName}
      eyebrow="Application History"
      subtitle={`${application.vacancy_title} · ${application.status.replaceAll("_", " ")}`}
      onClose={onClose}
      wide
    >
      <div className="space-y-6">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Interviews</h3>
          {interviews.length ? (
            <div className="divide-y divide-border rounded-xl border border-border">
              {interviews.map((item) => (
                <article className="space-y-1.5 p-4" key={item.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">{new Date(item.scheduled_at).toLocaleString()}</strong>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={item.outcome ?? "scheduled"} />
                      {!item.outcome && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyKey === `int-${item.id}`}
                            onClick={() => updateInterviewOutcome(item.id, "completed")}
                          >
                            Mark completed
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyKey === `int-${item.id}`}
                            onClick={() => updateInterviewOutcome(item.id, "cancelled")}
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.notes || "No interview notes."}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No interviews scheduled.</p>
          )}
        </section>

        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Human decisions</h3>
          {decisions.length ? (
            <div className="divide-y divide-border rounded-xl border border-border">
              {decisions.map((item) => (
                <article className="space-y-1 p-4" key={item.id}>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm">{item.actor}</strong>
                    <StatusBadge status={item.decision} />
                  </div>
                  <div className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</div>
                  <p className="text-sm text-foreground">{item.reason}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No final decisions recorded.</p>
          )}
        </section>

        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Recruiter notes</h3>
          {notes.length > 0 && (
            <div className="divide-y divide-border rounded-xl border border-border">
              {notes.map((item) => (
                <article className="space-y-1 p-4" key={item.id}>
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">{item.author}</strong>
                    <span className="text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{item.body}</p>
                </article>
              ))}
            </div>
          )}
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={saveNote}>
            <label className="block flex-1 space-y-1.5 text-sm font-medium">
              <span>Add a review note</span>
              <Textarea
                name="body"
                required
                maxLength={4000}
                rows={2}
                placeholder="Job-related observations for the review team"
              />
            </label>
            <Button type="submit" disabled={busyKey === "note"}>
              {busyKey === "note" ? "Saving…" : "Save note"}
            </Button>
          </form>
        </section>
      </div>
    </Dialog>
  );
}
