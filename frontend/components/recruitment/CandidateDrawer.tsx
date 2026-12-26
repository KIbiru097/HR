"use client";

import React, { useState } from "react";
import { ArrowUpRight, Download, ShieldCheck } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { ApplicantProfile, DocumentItem, downloadWithAuth, request } from "@/app/types";

export function CandidateDrawer({
  candidate,
  documents,
  isAdmin,
  anonymized = false,
  onClose,
  onReloadCandidate,
  onWorkspaceRefresh,
  onOpenFullEvaluation,
  onNotice,
  onError,
}: {
  candidate: ApplicantProfile | null;
  documents: DocumentItem[];
  isAdmin: boolean;
  anonymized?: boolean;
  onClose: () => void;
  onReloadCandidate: (id: number) => Promise<void>;
  onWorkspaceRefresh: () => Promise<void>;
  onOpenFullEvaluation: (id: number) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  if (!candidate) return null;

  async function verifyProfile(verified: boolean) {
    if (!candidate) return;
    setBusyKey("profile-verify");
    try {
      await request(`/api/applicants/${candidate.id}/verify?verified=${verified}`, { method: "PATCH" });
      await Promise.all([onReloadCandidate(candidate.id), onWorkspaceRefresh()]);
      onNotice(verified ? "Applicant profile marked verified." : "Applicant profile marked unverified.");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function verifyEvidence(kind: "skills" | "certifications", name: string, verified: boolean) {
    if (!candidate) return;
    const current = candidate[kind].map((item) => ({
      ...item,
      verified: item.name === name ? verified : item.verified,
    }));
    setBusyKey(`ev-${kind}-${name}`);
    try {
      await request(`/api/applicants/${candidate.id}/evidence`, {
        method: "PATCH",
        body: JSON.stringify({
          skills: kind === "skills" ? current : candidate.skills,
          certifications: kind === "certifications" ? current : candidate.certifications,
        }),
      });
      await Promise.all([onReloadCandidate(candidate.id), onWorkspaceRefresh()]);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function verifyRecord(kind: "education" | "experience" | "projects", id: number, verified: boolean) {
    if (!candidate) return;
    setBusyKey(`rec-${kind}-${id}`);
    try {
      await request(`/api/applicants/${candidate.id}/${kind}/${id}/verify?verified=${verified}`, {
        method: "PATCH",
      });
      await onReloadCandidate(candidate.id);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function archive() {
    if (!candidate) return;
    setBusyKey("archive");
    try {
      await request(`/api/applicants/${candidate.id}/archive?archived=true`, { method: "PATCH" });
      setConfirmArchive(false);
      onClose();
      onNotice("Applicant archived.");
      await onWorkspaceRefresh();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  const displayName = anonymized ? `Candidate #${candidate.id}` : candidate.full_name;
  const subtitle = anonymized
    ? "Anonymized review mode"
    : `${candidate.email} · ${candidate.phone ?? "No phone"} · ${candidate.location ?? "No location"}`;

  return (
    <>
      <Drawer
        open={Boolean(candidate)}
        wide
        title={displayName}
        eyebrow="Candidate Detail Drawer"
        subtitle={subtitle}
        onClose={onClose}
        headerExtra={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                onClose();
                onOpenFullEvaluation(candidate.id);
              }}
            >
              Full evaluation
              <ArrowUpRight className="size-3.5" />
            </Button>
            {isAdmin && (
              <Button variant="destructive" size="sm" onClick={() => setConfirmArchive(true)}>
                Archive
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground leading-relaxed">
            {candidate.summary || "No profile summary provided."}
          </p>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 px-4 py-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="size-4 text-primary" />
                Overall profile verification
              </div>
              <p className="text-xs text-muted-foreground">
                Confirms stated education/experience and treats absent items as missing rather than unverified.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={candidate.profile_verified}
                disabled={busyKey === "profile-verify"}
                onChange={(e) => verifyProfile(e.target.checked)}
              />
              <span>Verified</span>
            </label>
          </div>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Skills ({candidate.skills.length})</h3>
            {candidate.skills.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {candidate.skills.map((item) => (
                  <label
                    key={item.name}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm cursor-pointer hover:bg-muted/40"
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="inline-flex items-center gap-2 text-xs">
                      <StatusBadge status={item.verified ? "verified" : "unverified"} />
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={item.verified}
                        disabled={busyKey === `ev-skills-${item.name}`}
                        onChange={(e) => verifyEvidence("skills", item.name, e.target.checked)}
                      />
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No skills listed.</p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Certifications ({candidate.certifications.length})</h3>
            {candidate.certifications.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {candidate.certifications.map((item) => (
                  <label
                    key={item.name}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm cursor-pointer hover:bg-muted/40"
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="inline-flex items-center gap-2 text-xs">
                      <StatusBadge status={item.verified ? "verified" : "unverified"} />
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={item.verified}
                        disabled={busyKey === `ev-certifications-${item.name}`}
                        onChange={(e) => verifyEvidence("certifications", item.name, e.target.checked)}
                      />
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No certifications listed.</p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Education History</h3>
            {candidate.education.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {candidate.education.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">
                        {item.qualification} · {item.field_of_study}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.institution} · {item.start_year ?? "?"}–{item.end_year ?? "present"}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={item.verified ? "secondary" : "default"}
                      disabled={busyKey === `rec-education-${item.id}`}
                      onClick={() => verifyRecord("education", item.id, !item.verified)}
                    >
                      {item.verified ? "Verified ✓" : "Verify"}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No formal education entries ({candidate.education_level}).
              </p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Professional Experience</h3>
            {candidate.experience.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {candidate.experience.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">
                        {item.job_title} · {item.employer}
                      </div>
                      {item.description && <div className="text-xs text-muted-foreground">{item.description}</div>}
                    </div>
                    <Button
                      size="sm"
                      variant={item.verified ? "secondary" : "default"}
                      disabled={busyKey === `rec-experience-${item.id}`}
                      onClick={() => verifyRecord("experience", item.id, !item.verified)}
                    >
                      {item.verified ? "Verified ✓" : "Verify"}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No experience entries ({candidate.experience_years} yrs stated).
              </p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Projects</h3>
            {candidate.projects.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {candidate.projects.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">
                        {item.title}
                        {item.technologies ? ` · ${item.technologies}` : ""}
                      </div>
                      {item.description && <div className="text-xs text-muted-foreground">{item.description}</div>}
                      {item.url && /^https?:\/\//i.test(item.url) && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-xs text-primary hover:underline break-all"
                        >
                          {item.url}
                        </a>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant={item.verified ? "secondary" : "default"}
                      disabled={busyKey === `rec-projects-${item.id}`}
                      onClick={() => verifyRecord("projects", item.id, !item.verified)}
                    >
                      {item.verified ? "Verified ✓" : "Verify"}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No projects listed.</p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Supporting Documents</h3>
            {documents.length ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">{doc.filename}</div>
                      <div className="text-xs text-muted-foreground">
                        {Math.ceil(doc.size_bytes / 1024)} KB · {new Date(doc.uploaded_at).toLocaleDateString()}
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
            ) : (
              <p className="text-sm text-muted-foreground">No documents uploaded.</p>
            )}
          </section>
        </div>
      </Drawer>

      {confirmArchive && (
        <ConfirmDialog
          title="Archive applicant"
          message={`Archive ${displayName}? They will be hidden from active directories and rankings.`}
          confirmLabel="Archive"
          danger
          busy={busyKey === "archive"}
          onConfirm={archive}
          onCancel={() => setConfirmArchive(false)}
        />
      )}
    </>
  );
}
