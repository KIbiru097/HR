"use client";

import React, { FormEvent, useMemo, useState } from "react";
import {
  Activity,
  Archive,
  BarChart3,
  Briefcase,
  Eye,
  EyeOff,
  ShieldCheck,
  Sliders,
  UserPlus,
  Users,
} from "lucide-react";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AdminVacancy,
  Applicant,
  AuditEntry,
  StaffUser,
  Statistics,
  User,
  downloadWithAuth,
  request,
} from "@/app/types";

export function AdminWorkspace({
  currentUser,
  statistics,
  staffUsers,
  applicants,
  adminVacancies,
  auditEntries,
  onNavigate,
  onRefresh,
  onNotice,
  onError,
}: {
  currentUser: User;
  statistics: Statistics | null;
  staffUsers: StaffUser[];
  applicants: Applicant[];
  adminVacancies: AdminVacancy[];
  auditEntries: AuditEntry[];
  onNavigate: (tab: string) => void;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [userFilter, setUserFilter] = useState<"staff" | "applicant" | "all">("staff");
  const [auditSearch, setAuditSearch] = useState("");
  const [pendingUserToggle, setPendingUserToggle] = useState<StaffUser | null>(null);
  const [pendingArchiveApplicant, setPendingArchiveApplicant] = useState<Applicant | null>(null);
  const [exportVacancyId, setExportVacancyId] = useState<string>(() =>
    adminVacancies[0] ? String(adminVacancies[0].id) : ""
  );

  const staffCount = useMemo(
    () => staffUsers.filter((u) => u.role !== "applicant").length,
    [staffUsers]
  );
  const applicantUserCount = useMemo(
    () => staffUsers.filter((u) => u.role === "applicant").length,
    [staffUsers]
  );

  const visibleUsers = useMemo(() => {
    if (userFilter === "staff") return staffUsers.filter((u) => u.role !== "applicant");
    if (userFilter === "applicant") return staffUsers.filter((u) => u.role === "applicant");
    return staffUsers;
  }, [staffUsers, userFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditEntries;
    return auditEntries.filter(
      (entry) =>
        entry.action.toLowerCase().includes(q) ||
        entry.entity_type.toLowerCase().includes(q) ||
        entry.entity_id.toLowerCase().includes(q)
    );
  }, [auditEntries, auditSearch]);

  async function createStaffAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusyKey("add-staff");
    try {
      await request("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.get("full_name"),
          email: form.get("email"),
          password: form.get("password"),
          role: form.get("role"),
        }),
      });
      formElement.reset();
      onNotice("Staff account created.");
      await onRefresh();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function executeToggleActive(target: StaffUser) {
    setBusyKey(`staff-${target.id}`);
    try {
      await request(`/api/admin/users/${target.id}/active?is_active=${!target.is_active}`, {
        method: "PATCH",
      });
      setPendingUserToggle(null);
      onNotice(`${target.full_name} is now ${!target.is_active ? "active" : "inactive"}.`);
      await onRefresh();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function changeVacancyStatus(vacancy: AdminVacancy, status: string) {
    setBusyKey(`vac-status-${vacancy.id}`);
    try {
      await request(`/api/admin/vacancies/${vacancy.id}/status?status=${encodeURIComponent(status)}`, {
        method: "PATCH",
      });
      onNotice(`Vacancy status updated to ${status}.`);
      await onRefresh();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function executeArchiveApplicant(person: Applicant) {
    setBusyKey(`archive-${person.id}`);
    try {
      await request(`/api/applicants/${person.id}/archive?archived=true`, { method: "PATCH" });
      setPendingArchiveApplicant(null);
      onNotice(`${person.full_name} archived.`);
      await onRefresh();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* System Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Total Applicants", value: statistics?.total_applicants ?? applicants.length },
          { label: "Active Vacancies", value: statistics?.active_vacancies ?? 0 },
          { label: "HR & Admin Staff", value: staffCount },
          { label: "Applicant Accounts", value: applicantUserCount },
          { label: "Recent Audit Events", value: auditEntries.length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-2xs">
            <div className="text-xs font-medium text-muted-foreground">{stat.label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              <NumberTicker value={stat.value} />
            </div>
          </div>
        ))}
      </div>

      {/* Operational Configuration & Report Shortcuts (Strictly Supported Features) */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Sliders className="size-4 text-primary" />
                Prolog Evaluation Configuration
              </div>
              <CardDescription>
                Education, experience, skills, certification weights, and verified-evidence requirements are configured
                per vacancy for deterministic SWI-Prolog evaluation.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <Button variant="outline" size="sm" onClick={() => onNavigate("vacancies")}>
              <Briefcase className="size-3.5" />
              Configure Vacancy Weights
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <BarChart3 className="size-4 text-primary" />
              Compliance & Vacancy Reports
            </div>
            <CardDescription>
              Export auditable CSV or PDF reports or inspect qualification gaps in Reports & Analytics.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 pt-0">
            <Select
              aria-label="Vacancy for quick export"
              className="h-8 w-52 text-xs"
              value={exportVacancyId || (adminVacancies[0] ? String(adminVacancies[0].id) : "")}
              onChange={(e) => setExportVacancyId(e.target.value)}
            >
              {adminVacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              size="sm"
              disabled={!adminVacancies.length}
              onClick={() => {
                const vid = exportVacancyId || String(adminVacancies[0]?.id ?? "");
                if (!vid) return;
                downloadWithAuth(`/api/reports/vacancies/${vid}?format=pdf`, `vacancy-${vid}-report.pdf`).catch(
                  (e: Error) => onError(e.message)
                );
              }}
            >
              Export PDF
            </Button>
            <Button size="sm" onClick={() => onNavigate("reports")}>
              Open Reports
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* User & Role Management + Vacancy Lifecycle */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  User & Role Access Management
                </CardTitle>
                <CardDescription>
                  Create staff roles (Recruiter, Administrator) and manage active account status.
                </CardDescription>
              </div>
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                {(["staff", "applicant", "all"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setUserFilter(tab)}
                    className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors cursor-pointer ${
                      userFilter === tab ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={createStaffAccount} className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
                <UserPlus className="size-3.5 text-primary" />
                Provision Staff Account
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-xs font-medium">
                  <span>Full name</span>
                  <Input name="full_name" required minLength={2} placeholder="Jordan Taylor" />
                </label>
                <label className="block space-y-1 text-xs font-medium">
                  <span>Role</span>
                  <Select name="role" defaultValue="recruiter">
                    <option value="recruiter">Recruiter</option>
                    <option value="administrator">Administrator</option>
                  </Select>
                </label>
                <label className="block space-y-1 text-xs font-medium">
                  <span>Email</span>
                  <Input name="email" type="email" required placeholder="jordan@peoplewise.local" />
                </label>
                <label className="block space-y-1 text-xs font-medium">
                  <span>Temporary password (min 12 chars)</span>
                  <div className="relative">
                    <Input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      minLength={12}
                      required
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </label>
              </div>
              <Button type="submit" size="sm" disabled={busyKey === "add-staff"}>
                {busyKey === "add-staff" ? "Creating…" : "Create staff account"}
              </Button>
            </form>

            <DataTable maxHeightClass="max-h-96">
              <TableHeader sticky>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleUsers.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-semibold text-foreground">{item.full_name}</div>
                      <div className="text-xs text-muted-foreground">{item.email}</div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.role === "administrator"
                            ? "info"
                            : item.role === "recruiter"
                            ? "secondary"
                            : "neutral"
                        }
                        className="capitalize"
                      >
                        {item.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.is_active ? "active" : "closed"} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={item.is_active ? "outline" : "default"}
                        size="sm"
                        disabled={item.id === currentUser.id || busyKey === `staff-${item.id}`}
                        onClick={() => {
                          if (item.is_active) setPendingUserToggle(item);
                          else executeToggleActive(item);
                        }}
                      >
                        {item.id === currentUser.id
                          ? "Current user"
                          : item.is_active
                          ? "Deactivate"
                          : "Activate"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-semibold">
              <Briefcase className="size-4 text-primary" />
              Vacancy Lifecycle
            </CardTitle>
            <CardDescription>Publish, pause, close, or archive vacancies across the organization.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable maxHeightClass="max-h-[480px]">
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Vacancy</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adminVacancies.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-semibold text-foreground">{item.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.department ?? "No dept"} · {item.employment_type.replaceAll("_", " ")}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Select
                        aria-label={`Status for ${item.title}`}
                        className="h-8 w-32 text-xs"
                        value={item.status}
                        disabled={busyKey === `vac-status-${item.id}`}
                        onChange={(e) => changeVacancyStatus(item, e.target.value)}
                      >
                        <option value="draft">Draft</option>
                        <option value="active">Active</option>
                        <option value="closed">Closed</option>
                        <option value="archived">Archived</option>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          </CardContent>
        </Card>
      </div>

      {/* Applicant Archive Governance & Audit Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-semibold">
              <Users className="size-4 text-primary" />
              Applicant Records Governance
            </CardTitle>
            <CardDescription>Archive outdated applicant records (preserves audit history).</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable maxHeightClass="max-h-72">
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Applicant</TableHead>
                  <TableHead className="text-right">Archive</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applicants.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell>
                      <div className="font-medium">{person.full_name}</div>
                      <div className="text-xs text-muted-foreground">{person.email}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyKey === `archive-${person.id}`}
                        onClick={() => setPendingArchiveApplicant(person)}
                      >
                        <Archive className="size-3.5" />
                        Archive
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                <Activity className="size-4 text-primary" />
                System Audit Activity
              </CardTitle>
              <CardDescription>Recent authentication, verification, evaluation, and decision events.</CardDescription>
            </div>
            <Input
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter audit log…"
              className="h-8 w-52 text-xs"
              aria-label="Filter audit activity"
            />
          </CardHeader>
          <CardContent>
            <DataTable maxHeightClass="max-h-72">
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead className="text-right">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAudit.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-medium">
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{entry.action}</code>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {entry.entity_type} #{entry.entity_id}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                      {new Date(entry.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          </CardContent>
        </Card>
      </div>

      {pendingUserToggle && (
        <ConfirmDialog
          title={`Deactivate ${pendingUserToggle.full_name}`}
          message="This user will immediately lose sign-in access until reactivated by an administrator. Existing audit logs and recruitment records remain intact."
          confirmLabel="Deactivate user"
          danger
          busy={busyKey === `staff-${pendingUserToggle.id}`}
          onConfirm={() => executeToggleActive(pendingUserToggle)}
          onCancel={() => setPendingUserToggle(null)}
        />
      )}

      {pendingArchiveApplicant && (
        <ConfirmDialog
          title={`Archive ${pendingArchiveApplicant.full_name}`}
          message="Archiving removes this applicant from active candidate queues while retaining audit history."
          confirmLabel="Archive applicant"
          danger
          busy={busyKey === `archive-${pendingArchiveApplicant.id}`}
          onConfirm={() => executeArchiveApplicant(pendingArchiveApplicant)}
          onCancel={() => setPendingArchiveApplicant(null)}
        />
      )}
    </div>
  );
}
