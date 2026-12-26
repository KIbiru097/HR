"use client";

import React, { FormEvent, useMemo, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import ShapeGrid from "@/components/reactbits/ShapeGrid";
import { BlurFade } from "@/components/magicui/blur-fade";
import { GuestApplicationModal } from "@/components/portal/GuestApplicationModal";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { User, Vacancy, request } from "@/app/types";

export function AuthScreen({
  publicVacancies,
  darkMode,
  onToggleDark,
  onAuthenticated,
}: {
  publicVacancies: Vacancy[];
  darkMode: boolean;
  onToggleDark: () => void;
  onAuthenticated: (token: string, user: User) => void;
}) {
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [guestVacancyId, setGuestVacancyId] = useState<number | null>(null);
  const [roleQuery, setRoleQuery] = useState("");

  const filteredVacancies = useMemo(() => {
    const q = roleQuery.trim().toLowerCase();
    if (!q) return publicVacancies;
    return publicVacancies.filter((v) => {
      const reqMatch = v.requirements?.some((r) => r.value.toLowerCase().includes(q));
      return (
        v.title.toLowerCase().includes(q) ||
        (v.department ?? "").toLowerCase().includes(q) ||
        (v.education_field ?? "").toLowerCase().includes(q) ||
        Boolean(reqMatch)
      );
    });
  }, [publicVacancies, roleQuery]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await request<{ access_token: string; user: User }>(
        registering ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            full_name: form.get("full_name"),
            email: form.get("email"),
            password: form.get("password"),
          }),
        }
      );
      onAuthenticated(result.access_token, result.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-background text-foreground lg:grid-cols-12">
      {/* Left Branded Careers & Architecture Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0c1322] p-8 text-slate-100 lg:col-span-6 lg:flex xl:col-span-6 xl:p-10">
        <div className="pointer-events-none absolute inset-0 z-0">
          <ShapeGrid
            shape="square"
            cellSize={44}
            lineWidth={1}
            direction="diagonal"
            speed={0.22}
            lineColor="rgba(148, 163, 184, 0.12)"
            hoverColor="#4f75f6"
            hoverFillColor="#3559e0"
            fillOpacity={0.14}
            glow={0.18}
            clickCascade={false}
            opacity={0.95}
          />
          <div className="absolute -top-28 -left-24 size-96 rounded-full bg-[#3559e0]/20 blur-3xl" />
          <div className="absolute -right-24 bottom-0 size-80 rounded-full bg-emerald-500/10 blur-3xl" />
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f75f6] to-[#2744b8] text-lg font-bold text-white shadow-md shadow-blue-950/50">
              P
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight text-white">Peoplewise</div>
              <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Intelligent Recruitment System
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-[11px] font-medium text-blue-200">
            <Sparkles className="size-3 text-blue-400" />
            SWI-Prolog Engine
          </span>
        </div>

        <BlurFade delay={0.05} className="relative z-10 my-6 space-y-5">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-white xl:text-[34px] leading-tight">
              Structured hiring built around transparent human judgment.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300">
              Browse open roles and apply directly as a guest with your CV, or sign in to manage applications,
              verify evidence, and review explainable Prolog rankings.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="size-4 text-blue-400" />
                Requirement Matrix
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Rule-by-rule trace separating matched, unverified, and missing evidence.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <UserCheck className="size-4 text-emerald-400" />
                Human-Led Decisions
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Prolog assists screening and ranking; authorized HR staff record final outcomes.
              </p>
            </div>
          </div>

          {/* Interactive Public Careers Board */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 shadow-xl backdrop-blur-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
                  Public Careers Board
                </span>
                <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[11px] font-semibold text-blue-300 tabular-nums">
                  {publicVacancies.length} open
                </span>
              </div>
              {publicVacancies.length > 0 && (
                <button
                  type="button"
                  onClick={() => setGuestVacancyId(publicVacancies[0].id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#3559e0] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#4f75f6] cursor-pointer"
                >
                  Apply as Guest
                  <ArrowRight className="size-3" />
                </button>
              )}
            </div>

            {publicVacancies.length > 0 ? (
              <>
                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-slate-400" />
                  <input
                    value={roleQuery}
                    onChange={(e) => setRoleQuery(e.target.value)}
                    placeholder="Filter open roles by title, skill, or field…"
                    aria-label="Filter public vacancies"
                    className="h-8 w-full rounded-lg border border-slate-800 bg-slate-950/75 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {filteredVacancies.length > 0 ? (
                    filteredVacancies.map((v) => (
                      <div
                        key={v.id}
                        className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/70 px-3.5 py-2.5 transition-colors hover:border-blue-500/60 hover:bg-slate-900/90"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Briefcase className="size-3.5 shrink-0 text-blue-400" />
                            <span className="truncate text-xs font-semibold text-white">{v.title}</span>
                            {v.department && (
                              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                                {v.department}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span>
                              {v.required_education ? `${v.required_education} · ` : ""}
                              {v.minimum_experience} yrs exp
                            </span>
                            {v.requirements?.slice(0, 3).map((r) => (
                              <span
                                key={`${r.category}-${r.value}`}
                                className="rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300"
                              >
                                {r.value}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGuestVacancyId(v.id)}
                          className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-blue-300 transition-colors hover:border-blue-500 hover:bg-blue-600 hover:text-white cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-4 text-center text-xs text-slate-400">
                      No open positions match &ldquo;{roleQuery}&rdquo;.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-4 text-center text-xs text-slate-400">
                No active vacancies published right now.
              </div>
            )}
          </div>
        </BlurFade>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span>Peoplewise Enterprise ATS</span>
          <span>PostgreSQL · FastAPI · SWI-Prolog</span>
        </div>
      </section>

      {/* Right Authentication & Mobile Public Board Panel */}
      <section className="relative flex flex-col justify-between px-6 py-6 sm:px-10 lg:col-span-6 xl:col-span-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              P
            </div>
            <span className="text-base font-bold tracking-tight">Peoplewise</span>
          </div>
          <ThemeToggle darkMode={darkMode} onToggle={onToggleDark} />
        </div>

        <BlurFade delay={0.08} className="mx-auto w-full max-w-md space-y-6 py-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                  {registering ? "Applicant Registration" : "Workspace Sign In"}
                </div>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                  {registering ? "Create your account" : "Sign in to Peoplewise"}
                </h2>
              </div>
              <div className="inline-flex rounded-lg border border-border bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRegistering(false);
                    setError("");
                  }}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                    !registering ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegistering(true);
                    setError("");
                  }}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                    registering ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                  }`}
                >
                  Register
                </button>
              </div>
            </div>

            <p className="mb-5 text-sm text-muted-foreground">
              {registering
                ? "Create an applicant profile to track applications and manage supporting documents."
                : "Sign in to the applicant portal, recruiter dashboard, or administrator console."}
            </p>

            {error && (
              <div
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/70 dark:text-red-200"
                role="alert"
              >
                {error}
              </div>
            )}

            <form onSubmit={authenticate} className="space-y-4">
              {registering && (
                <label className="block space-y-1.5 text-sm font-medium text-foreground">
                  <span>Full name</span>
                  <Input name="full_name" required minLength={2} autoComplete="name" placeholder="Alex Morgan" />
                </label>
              )}

              <label className="block space-y-1.5 text-sm font-medium text-foreground">
                <span>Email address</span>
                <Input name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
              </label>

              <label className="block space-y-1.5 text-sm font-medium text-foreground">
                <span>Password</span>
                <div className="relative">
                  <Input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={registering ? 12 : 1}
                    autoComplete={registering ? "new-password" : "current-password"}
                    placeholder={registering ? "Minimum 12 characters" : "Enter your password"}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-2 right-2.5 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </label>

              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy ? "Authenticating…" : registering ? "Create applicant account" : "Sign in"}
                <ArrowRight className="size-4" />
              </Button>
            </form>

            {publicVacancies.length > 0 && (
              <div className="mt-5 rounded-xl border border-border bg-muted/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-foreground">Applying for a role?</div>
                    <div className="text-[11px] text-muted-foreground">
                      Submit your qualifications and CV without an account.
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setGuestVacancyId(publicVacancies[0].id)}
                  >
                    Apply as Guest
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Role-protected access for Applicants, Recruiters, and Administrators.</span>
            </div>
          </div>

          {/* Mobile Open Positions List */}
          {publicVacancies.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs lg:hidden">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Open Positions
                </span>
                <Badge variant="secondary">{publicVacancies.length}</Badge>
              </div>
              <div className="space-y-2.5">
                {publicVacancies.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">{v.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {v.required_education ? `${v.required_education} · ` : ""}
                        {v.minimum_experience} yrs exp
                      </div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => setGuestVacancyId(v.id)}>
                      Apply
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </BlurFade>

        <div className="text-center text-xs text-muted-foreground">
          Demo staff accounts are listed in the project README.
        </div>
      </section>

      {guestVacancyId !== null && publicVacancies.length > 0 && (
        <GuestApplicationModal
          vacancies={publicVacancies}
          initialVacancyId={guestVacancyId}
          onClose={() => setGuestVacancyId(null)}
        />
      )}
    </main>
  );
}
