"use client";

import React, { FormEvent, useEffect, useState } from "react";
import { Briefcase, Calendar, Edit3, Eye, Plus, Users } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/input";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AdminVacancy,
  Application,
  DatasetOccupation,
  DatasetSkill,
  Vacancy,
  VacancyDetail,
  request,
} from "@/app/types";

export function VacancyWorkspace({
  vacancies,
  adminVacancies,
  applications,
  isAdmin,
  onRefreshAll,
  onNotice,
  onError,
}: {
  vacancies: Vacancy[];
  adminVacancies: AdminVacancy[];
  applications: Application[];
  isAdmin: boolean;
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingVacancy, setEditingVacancy] = useState<VacancyDetail | null>(null);
  const [detailVacancy, setDetailVacancy] = useState<VacancyDetail | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // O*NET 31.1 suggestions state
  const [datasetOccupations, setDatasetOccupations] = useState<DatasetOccupation[]>([]);
  const [datasetRole, setDatasetRole] = useState("");
  const [datasetSkills, setDatasetSkills] = useState<DatasetSkill[]>([]);
  const [datasetSearch, setDatasetSearch] = useState("");
  const [requiredSkillInput, setRequiredSkillInput] = useState("");
  const [verifiedOnlyRequired, setVerifiedOnlyRequired] = useState(false);
  const [weights, setWeights] = useState({ edu: 25, exp: 25, skills: 40, cert: 10 });

  useEffect(() => {
    request<{ occupations: DatasetOccupation[] }>("/api/datasets/onet/occupations")
      .then((data) => setDatasetOccupations(data.occupations))
      .catch(() => setDatasetOccupations([]));
  }, []);

  useEffect(() => {
    if (!datasetRole) {
      setDatasetSkills([]);
      return;
    }
    request<{ skills: DatasetSkill[] }>(`/api/datasets/onet/occupations/${encodeURIComponent(datasetRole)}/skills`)
      .then((data) => setDatasetSkills(data.skills))
      .catch(() => setDatasetSkills([]));
  }, [datasetRole]);

  const visibleDatasetSkills = datasetSearch.trim()
    ? datasetSkills
        .filter((item) => item.skill.toLowerCase().includes(datasetSearch.trim().toLowerCase()))
        .slice(0, 30)
    : [
        ...datasetSkills.filter((item) => item.category === "software").slice(0, 18),
        ...datasetSkills.filter((item) => item.category === "essential"),
      ];

  const rows = buildVacancyRows(vacancies, adminVacancies, applications);

  async function openDetails(id: number) {
    setBusyKey(`detail-${id}`);
    try {
      setDetailVacancy(await request<VacancyDetail>(`/api/vacancies/${id}`));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function openEdit(id: number) {
    setBusyKey(`edit-${id}`);
    try {
      const detail = await request<VacancyDetail>(`/api/vacancies/${id}`);
      setEditingVacancy(detail);
      setRequiredSkillInput(
        detail.requirements
          .filter((r) => r.category === "skill" && r.mandatory)
          .map((r) => r.value)
          .join(", ")
      );
      setVerifiedOnlyRequired(detail.requirements.some((r) => r.mandatory && r.verified_only));
      setWeights({
        edu: detail.education_weight,
        exp: detail.experience_weight,
        skills: detail.skills_weight,
        cert: detail.certifications_weight,
      });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusyKey("create-vacancy");
    try {
      await request<Vacancy>("/api/vacancies", {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          description: form.get("description") || null,
          department: form.get("department") || null,
          employment_type: form.get("employment_type"),
          status: "active",
          required_education: form.get("education") || null,
          application_deadline: form.get("deadline")
            ? new Date(`${form.get("deadline")}T23:59:59Z`).toISOString()
            : null,
          education_field: form.get("field") || null,
          minimum_experience: Number(form.get("experience")),
          education_weight: weights.edu,
          experience_weight: weights.exp,
          skills_weight: weights.skills,
          certifications_weight: weights.cert,
          requirements: [
            ...requiredSkillInput
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((value) => ({
                category: "skill",
                value,
                mandatory: true,
                verified_only: verifiedOnlyRequired,
              })),
            ...String(form.get("preferred_skills") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((value) => ({ category: "skill", value, mandatory: false, verified_only: false })),
            ...String(form.get("required_certifications") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((value) => ({
                category: "certification",
                value,
                mandatory: true,
                verified_only: verifiedOnlyRequired,
              })),
            ...String(form.get("preferred_certifications") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((value) => ({ category: "certification", value, mandatory: false, verified_only: false })),
          ],
        }),
      });
      setCreateOpen(false);
      setRequiredSkillInput("");
      setDatasetRole("");
      setVerifiedOnlyRequired(false);
      onNotice("Vacancy created and published.");
      await onRefreshAll();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingVacancy) return;
    const form = new FormData(event.currentTarget);
    const deadlineRaw = String(form.get("deadline") ?? "").trim();
    const eduVal = String(form.get("education") ?? "");
    const existingMeta = new Map(
      editingVacancy.requirements.map((r) => [`${r.category}:${r.value.trim().toLowerCase()}`, r])
    );

    const buildReq = (category: "skill" | "certification", value: string, mandatory: boolean) => {
      const prev = existingMeta.get(`${category}:${value.toLowerCase()}`);
      return {
        category,
        value,
        mandatory,
        verified_only: mandatory ? verifiedOnlyRequired : prev?.verified_only ?? false,
        weight: prev?.weight ?? 1,
      };
    };

    setBusyKey("edit-vacancy");
    try {
      await request(`/api/vacancies/${editingVacancy.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: form.get("title"),
          status: editingVacancy.status,
          description: form.get("description") || null,
          department: form.get("department") || null,
          employment_type: form.get("employment_type"),
          application_deadline: deadlineRaw ? new Date(`${deadlineRaw}T23:59:59Z`).toISOString() : null,
          required_education: eduVal || null,
          education_field: form.get("field") || null,
          minimum_experience: Number(form.get("experience")),
          education_weight: weights.edu,
          experience_weight: weights.exp,
          skills_weight: weights.skills,
          certifications_weight: weights.cert,
          requirements: [
            ...requiredSkillInput
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((v) => buildReq("skill", v, true)),
            ...String(form.get("preferred_skills") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((v) => buildReq("skill", v, false)),
            ...String(form.get("required_certifications") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((v) => buildReq("certification", v, true)),
            ...String(form.get("preferred_certifications") ?? "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
              .map((v) => buildReq("certification", v, false)),
          ],
        }),
      });
      setEditingVacancy(null);
      onNotice("Vacancy updated.");
      await onRefreshAll();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  const totalWeight = weights.edu + weights.exp + weights.skills + weights.cert;
  const drawerMode = createOpen ? "create" : editingVacancy ? "edit" : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {rows.length} configured role(s) · {applications.length} total application(s)
        </div>
        <Button
          onClick={() => {
            setRequiredSkillInput("");
            setDatasetRole("");
            setVerifiedOnlyRequired(false);
            setWeights({ edu: 25, exp: 25, skills: 40, cert: 10 });
            setCreateOpen(true);
          }}
        >
          <Plus className="size-4" />
          Create vacancy
        </Button>
      </div>

      {rows.length > 0 ? (
        <DataTable maxHeightClass="max-h-[600px]">
          <TableHeader sticky>
            <TableRow>
              <TableHead>Job Title</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Required Qualifications</TableHead>
              <TableHead>Applicants</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="font-semibold text-foreground">{row.title}</div>
                  {row.employmentType && (
                    <div className="text-xs text-muted-foreground capitalize">
                      {row.employmentType.replaceAll("_", " ")}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{row.department ?? "—"}</TableCell>
                <TableCell>
                  <div className="text-xs text-foreground">
                    {row.requiredEducation ? `${row.requiredEducation} · ` : "Any education · "}
                    {row.minimumExperience} yrs exp
                  </div>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                    <Users className="size-3.5 text-muted-foreground" />
                    {row.applicantCount}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyKey === `detail-${row.id}`}
                      onClick={() => openDetails(row.id)}
                    >
                      <Eye className="size-3.5" />
                      Details
                    </Button>
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyKey === `edit-${row.id}`}
                        onClick={() => openEdit(row.id)}
                      >
                        <Edit3 className="size-3.5" />
                        Edit
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </DataTable>
      ) : (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={Briefcase}
            title="No vacancies defined"
            description="Create a vacancy to define education, experience, skill, and certification requirements."
            action={<Button onClick={() => setCreateOpen(true)}>Create vacancy</Button>}
          />
        </div>
      )}

      {/* Vacancy Details Drawer */}
      <Drawer
        open={Boolean(detailVacancy)}
        wide
        title={detailVacancy?.title ?? "Vacancy Details"}
        eyebrow="Role Specification"
        subtitle={
          detailVacancy
            ? `${detailVacancy.department ?? "General"} · ${detailVacancy.employment_type.replaceAll("_", " ")}`
            : undefined
        }
        onClose={() => setDetailVacancy(null)}
        headerExtra={
          isAdmin && detailVacancy ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const id = detailVacancy.id;
                setDetailVacancy(null);
                openEdit(id);
              }}
            >
              Edit
            </Button>
          ) : null
        }
      >
        {detailVacancy && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detailVacancy.status} />
              {detailVacancy.application_deadline && (
                <Badge variant="outline">
                  <Calendar className="size-3" />
                  Deadline {new Date(detailVacancy.application_deadline).toLocaleDateString()}
                </Badge>
              )}
            </div>

            {detailVacancy.description && (
              <p className="text-sm leading-relaxed text-muted-foreground">{detailVacancy.description}</p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <div className="text-xs font-semibold text-muted-foreground uppercase">Education Requirement</div>
                <div className="mt-1 text-sm font-semibold capitalize">
                  {detailVacancy.required_education ?? "Not required"}
                </div>
                <div className="text-xs text-muted-foreground">
                  Field: {detailVacancy.education_field ?? "Any field"}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <div className="text-xs font-semibold text-muted-foreground uppercase">Experience Requirement</div>
                <div className="mt-1 text-sm font-semibold">
                  {detailVacancy.minimum_experience} years minimum
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Skills & Certifications</h3>
              {detailVacancy.requirements.length ? (
                <div className="flex flex-wrap gap-2">
                  {detailVacancy.requirements.map((r, i) => (
                    <Badge key={i} variant={r.mandatory ? "info" : "secondary"}>
                      {r.category}: {r.value} ({r.mandatory ? "Mandatory" : "Preferred"}
                      {r.verified_only ? ", Verified only" : ""})
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No skill/certification rules configured.</p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Evaluation Weights</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border border-border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Education</div>
                  <div className="text-base font-bold tabular-nums">{detailVacancy.education_weight}%</div>
                </div>
                <div className="rounded-lg border border-border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Experience</div>
                  <div className="text-base font-bold tabular-nums">{detailVacancy.experience_weight}%</div>
                </div>
                <div className="rounded-lg border border-border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Skills</div>
                  <div className="text-base font-bold tabular-nums">{detailVacancy.skills_weight}%</div>
                </div>
                <div className="rounded-lg border border-border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Certifications</div>
                  <div className="text-base font-bold tabular-nums">{detailVacancy.certifications_weight}%</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Structured 6-Section Create / Edit Vacancy Drawer */}
      <Drawer
        open={drawerMode !== null}
        wide
        title={drawerMode === "edit" ? `Edit ${editingVacancy?.title}` : "Create New Vacancy"}
        eyebrow="Structured Role Configuration"
        onClose={() => {
          setCreateOpen(false);
          setEditingVacancy(null);
        }}
      >
        <form
          key={editingVacancy ? `edit-${editingVacancy.id}` : "create-vacancy"}
          onSubmit={drawerMode === "edit" ? submitEdit : submitCreate}
          className="space-y-6"
        >
          {/* 1. Job Information */}
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              1. Job Information
            </h3>
            <label className="block space-y-1 text-sm font-medium">
              <span>Job title</span>
              <Input name="title" required defaultValue={editingVacancy?.title ?? ""} placeholder="Software Engineer" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                <span>Department</span>
                <Input name="department" defaultValue={editingVacancy?.department ?? ""} placeholder="Engineering" />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Employment type</span>
                <Select name="employment_type" defaultValue={editingVacancy?.employment_type ?? "full_time"}>
                  <option value="full_time">Full time</option>
                  <option value="part_time">Part time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                  <option value="temporary">Temporary</option>
                </Select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                <span>Description</span>
                <Input
                  name="description"
                  defaultValue={editingVacancy?.description ?? ""}
                  placeholder="Role summary and responsibilities"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Application deadline</span>
                <Input
                  name="deadline"
                  type="date"
                  defaultValue={editingVacancy?.application_deadline ? editingVacancy.application_deadline.slice(0, 10) : ""}
                />
              </label>
            </div>
          </section>

          {/* 2. Education Requirements */}
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              2. Education Requirements
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                <span>Minimum education</span>
                <Select name="education" defaultValue={editingVacancy ? editingVacancy.required_education ?? "" : "bachelor"}>
                  <option value="">Not required</option>
                  <option value="diploma">Diploma</option>
                  <option value="bachelor">Bachelor</option>
                  <option value="master">Master</option>
                  <option value="phd">PhD</option>
                </Select>
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Relevant field of study</span>
                <Input
                  name="field"
                  defaultValue={editingVacancy?.education_field ?? ""}
                  placeholder="Leave empty for any field"
                />
              </label>
            </div>
          </section>

          {/* 3. Experience Requirements */}
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              3. Experience Requirements
            </h3>
            <label className="block max-w-xs space-y-1 text-sm font-medium">
              <span>Minimum years of relevant experience</span>
              <Input
                name="experience"
                type="number"
                min="0"
                max="80"
                step="0.5"
                defaultValue={editingVacancy?.minimum_experience ?? 1}
              />
            </label>
          </section>

          {/* 4. Required Skills (+ O*NET 31.1 suggestions) */}
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              4. Required & Preferred Skills
            </h3>
            <label className="block space-y-1 text-sm font-medium">
              <span>O*NET 31.1 occupation suggestions</span>
              <Select value={datasetRole} onChange={(e) => setDatasetRole(e.target.value)}>
                <option value="">Choose an occupation for skill suggestions</option>
                {datasetOccupations.map((item) => (
                  <option key={item.onet_soc_code} value={item.onet_soc_code}>
                    {item.project_role} · {item.onet_occupation}
                  </option>
                ))}
              </Select>
            </label>

            {datasetSkills.length > 0 && (
              <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                <Input
                  aria-label="Filter O*NET skills"
                  value={datasetSearch}
                  onChange={(e) => setDatasetSearch(e.target.value)}
                  placeholder="Filter O*NET skills…"
                />
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  {visibleDatasetSkills.map((item) => (
                    <button
                      type="button"
                      key={`${item.category}-${item.skill}`}
                      onClick={() =>
                        setRequiredSkillInput((cur) =>
                          cur
                            .split(",")
                            .map((s) => s.trim())
                            .includes(item.skill)
                            ? cur
                            : [cur.trim(), item.skill].filter(Boolean).join(", ")
                        )
                      }
                      className="rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent cursor-pointer"
                    >
                      {item.skill}
                      {item.hot_technology === "Y" ? " ★" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="block space-y-1 text-sm font-medium">
              <span>Required skills (mandatory, comma separated)</span>
              <Input
                name="required_skills"
                value={requiredSkillInput}
                onChange={(e) => setRequiredSkillInput(e.target.value)}
                placeholder="Python, SQL"
              />
            </label>
            <label className="block space-y-1 text-sm font-medium">
              <span>Preferred skills (optional, comma separated)</span>
              <Input
                name="preferred_skills"
                defaultValue={
                  editingVacancy?.requirements
                    .filter((r) => r.category === "skill" && !r.mandatory)
                    .map((r) => r.value)
                    .join(", ") ?? ""
                }
                placeholder="Git, Docker"
              />
            </label>
          </section>

          {/* 5. Certifications */}
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              5. Certifications & Verification Policy
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                <span>Required certifications</span>
                <Input
                  name="required_certifications"
                  defaultValue={
                    editingVacancy?.requirements
                      .filter((r) => r.category === "certification" && r.mandatory)
                      .map((r) => r.value)
                      .join(", ") ?? ""
                  }
                  placeholder="AWS Cloud Practitioner"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Preferred certifications</span>
                <Input
                  name="preferred_certifications"
                  defaultValue={
                    editingVacancy?.requirements
                      .filter((r) => r.category === "certification" && !r.mandatory)
                      .map((r) => r.value)
                      .join(", ") ?? ""
                  }
                  placeholder="Security+"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={verifiedOnlyRequired}
                onChange={(e) => setVerifiedOnlyRequired(e.target.checked)}
              />
              <span>Require HR-verified evidence for mandatory skills & certifications</span>
            </label>
          </section>

          {/* 6. Evaluation Criteria & Weights */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-sm font-semibold text-foreground">6. Evaluation Criteria & Weights</h3>
              <Badge variant={Math.abs(totalWeight - 100) <= 0.01 ? "success" : "destructive"}>
                Total: {totalWeight}%
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block space-y-1 text-xs font-semibold text-muted-foreground">
                <span>Education wt</span>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={weights.edu}
                  onChange={(e) => setWeights((w) => ({ ...w, edu: Number(e.target.value) }))}
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold text-muted-foreground">
                <span>Experience wt</span>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={weights.exp}
                  onChange={(e) => setWeights((w) => ({ ...w, exp: Number(e.target.value) }))}
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold text-muted-foreground">
                <span>Skills wt</span>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={weights.skills}
                  onChange={(e) => setWeights((w) => ({ ...w, skills: Number(e.target.value) }))}
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-semibold text-muted-foreground">
                <span>Cert wt</span>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={weights.cert}
                  onChange={(e) => setWeights((w) => ({ ...w, cert: Number(e.target.value) }))}
                  required
                />
              </label>
            </div>
          </section>

          <div className="flex justify-end gap-2.5 border-t border-border pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                setEditingVacancy(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={Math.abs(totalWeight - 100) > 0.01 || busyKey === "create-vacancy" || busyKey === "edit-vacancy"}
            >
              {busyKey ? "Saving…" : drawerMode === "edit" ? "Save vacancy changes" : "Publish vacancy"}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

function buildVacancyRows(
  vacancies: Vacancy[],
  adminVacancies: AdminVacancy[],
  applications: Application[]
) {
  const counts = new Map<number, number>();
  applications.forEach((a) => counts.set(a.vacancy_id, (counts.get(a.vacancy_id) ?? 0) + 1));

  if (adminVacancies.length > 0) {
    const publicMap = new Map(vacancies.map((v) => [v.id, v]));
    return adminVacancies.map((av) => {
      const pub = publicMap.get(av.id);
      return {
        id: av.id,
        title: av.title,
        status: av.status,
        department: av.department,
        employmentType: av.employment_type,
        requiredEducation: pub?.required_education ?? null,
        minimumExperience: pub?.minimum_experience ?? 0,
        applicantCount: counts.get(av.id) ?? 0,
      };
    });
  }

  return vacancies.map((v) => ({
    id: v.id,
    title: v.title,
    status: v.status,
    department: null as string | null,
    employmentType: null as string | null,
    requiredEducation: v.required_education,
    minimumExperience: v.minimum_experience,
    applicantCount: counts.get(v.id) ?? 0,
  }));
}
