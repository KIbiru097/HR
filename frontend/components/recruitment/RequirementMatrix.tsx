"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApplicantProfile, RequirementDetail, RuleTraceEntry } from "@/app/types";

function describeCandidateEvidence(detail: RequirementDetail, profile?: ApplicantProfile | null): string {
  const cat = String(detail.category).toLowerCase();
  const val = String(detail.value);

  if (cat === "education") {
    if (profile?.education && profile.education.length > 0) {
      const top = profile.education[0];
      return `${top.qualification} (${top.field_of_study}) · ${top.verified ? "Verified" : "Unverified"}`;
    }
    if (profile) {
      return `${profile.education_level}${profile.field_of_study ? ` in ${profile.field_of_study}` : ""} · ${
        profile.profile_verified ? "Profile verified" : "Profile unverified"
      }`;
    }
  }

  if (cat === "experience") {
    if (profile) {
      const count = profile.experience.length;
      const verifiedCount = profile.experience.filter((e) => e.verified).length;
      if (count > 0) {
        return `${count} record(s) (${verifiedCount} verified)`;
      }
      return `${profile.experience_years} yrs stated · ${
        profile.profile_verified ? "Profile verified" : "Profile unverified"
      }`;
    }
  }

  if (cat === "skill" && profile) {
    const found = profile.skills.find((s) => s.name.trim().toLowerCase() === val.trim().toLowerCase());
    if (found) return `${found.name} listed (${found.verified ? "Verified" : "Unverified"})`;
    return profile.profile_verified ? "Not listed on verified profile" : "Not listed (profile unverified)";
  }

  if (cat === "certification" && profile) {
    const found = profile.certifications.find((c) => c.name.trim().toLowerCase() === val.trim().toLowerCase());
    if (found) return `${found.name} listed (${found.verified ? "Verified" : "Unverified"})`;
    return profile.profile_verified ? "Not listed on verified profile" : "Not listed (profile unverified)";
  }

  if (detail.status === "matched") return "Evidence matched";
  if (detail.status === "unverified") return "Verification pending";
  return "No qualifying evidence";
}

function resultLabel(status: string): string {
  if (status === "matched") return "Satisfied";
  if (status === "unverified") return "Review required";
  if (status === "missing") return "Missing";
  return status.replaceAll("_", " ");
}

export function RequirementMatrix({
  requirementDetails,
  ruleTrace,
  profile,
}: {
  requirementDetails: RequirementDetail[];
  ruleTrace: RuleTraceEntry[];
  profile?: ApplicantProfile | null;
}) {
  const [traceOpen, setTraceOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border bg-muted/40 px-4 py-3">
          <h3 className="text-sm font-semibold text-foreground">Requirement Evidence Matrix</h3>
          <p className="text-xs text-muted-foreground">
            Direct comparison of vacancy criteria against applicant evidence from SWI-Prolog.
          </p>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Requirement</TableHead>
              <TableHead>Candidate Evidence</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requirementDetails.map((detail, idx) => (
              <TableRow key={`${detail.category}-${detail.value}-${idx}`}>
                <TableCell>
                  <div className="font-medium text-foreground">
                    <span className="capitalize text-muted-foreground">{detail.category}: </span>
                    {String(detail.value)}
                    {detail.category === "experience" ? " yrs" : ""}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {describeCandidateEvidence(detail, profile)}
                </TableCell>
                <TableCell>
                  <span className="text-xs font-medium text-muted-foreground">
                    {detail.mandatory ? "Mandatory" : "Preferred"}
                    {detail.verified_only ? " · Verified only" : ""}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={detail.status} label={resultLabel(detail.status)} />
                </TableCell>
              </TableRow>
            ))}
            {requirementDetails.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  No specific requirements configured on this vacancy.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Expandable Technical Prolog Inference Trace */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <button
          type="button"
          onClick={() => setTraceOpen(!traceOpen)}
          aria-expanded={traceOpen}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40 cursor-pointer"
        >
          <span>
            Prolog Inference Trace ({ruleTrace.length} criteria · {requirementDetails.length} requirement rules)
          </span>
          {traceOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
        </button>

        {traceOpen && (
          <div className="space-y-4 border-t border-border p-4">
            {ruleTrace.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Criterion</TableHead>
                    <TableHead>Prolog Rule</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Weight (Cfg → Norm)</TableHead>
                    <TableHead>Contribution</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ruleTrace.map((entry) => (
                    <TableRow key={entry.criterion}>
                      <TableCell className="font-medium capitalize">{entry.criterion}</TableCell>
                      <TableCell>
                        <code className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {entry.rule}
                        </code>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={entry.status} />
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {entry.configured_weight}% →{" "}
                        {entry.applicable ? `${entry.normalized_weight.toFixed(1)}%` : "excluded"}
                      </TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        +{entry.weighted_contribution.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {requirementDetails.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Weight</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Prolog Rule</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requirementDetails.map((detail, idx) => (
                    <TableRow key={`${detail.category}-${detail.value}-trace-${idx}`}>
                      <TableCell className="capitalize">{detail.category}</TableCell>
                      <TableCell className="font-medium">{String(detail.value)}</TableCell>
                      <TableCell className="tabular-nums">{detail.weight ?? 1}</TableCell>
                      <TableCell>
                        <StatusBadge status={detail.status} />
                      </TableCell>
                      <TableCell>
                        <code className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {detail.rule ?? "—"}
                        </code>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
