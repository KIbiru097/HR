"use client";

import React, { FormEvent, useState } from "react";
import { ArrowRight, Briefcase, CheckCircle2, Eye, EyeOff, ShieldCheck, UserCheck } from "lucide-react";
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
      {/* Left Branded Panel with React Bits ShapeGrid */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#101827] p-10 text-slate-100 lg:col-span-6 lg:flex xl:col-span-5">
        <div className="pointer-events-none absolute inset-0 z-0">
          <ShapeGrid
            shape="square"
            cellSize={44}
            lineWidth={1}
            direction="diagonal"
            speed={0.22}
            lineColor="rgba(148, 163, 184, 0.14)"
            hoverColor="#4f75f6"
            hoverFillColor="#3559e0"
            fillOpacity={0.14}
            glow={0.18}
            clickCascade={false}
            opacity={0.95}
          />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#3559E0] text-lg font-bold text-white shadow-sm">
            P
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight text-white">Peoplewise</div>
            <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Intelligent Recruitment System
            </div>
          </div>
        </div>

        <BlurFade delay={0.05} className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-medium text-blue-200">
            <ShieldCheck className="size-3.5 text-blue-400" />
            Explainable SWI-Prolog Recruitment Engine
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-white xl:text-[34px] leading-tight">
            Structured hiring evaluation built around transparent human judgment.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Evaluate applicant qualifications against explicit vacancy criteria, distinguish unverified claims
            from confirmed gaps, and document every hiring decision with an auditable reasoning trace.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="size-4 text-blue-400" />
                Requirement Matrix
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Rule-by-rule evaluation separating matched, unverified, and missing evidence.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <UserCheck className="size-4 text-emerald-400" />
                Human-Led Decisions
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Prolog assists screening and ranking; authorized HR staff record final decisions.
              </p>
            </div>
          </div>

          {publicVacancies.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  Open Positions ({publicVacancies.length})
                </span>
                <button
                  type="button"
                  onClick={() => setGuestVacancyId(publicVacancies[0].id)}
                  className="text-xs font-medium text-blue-300 hover:text-blue-200 underline-offset-2 hover:underline cursor-pointer"
                >
                  Apply as Guest
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {publicVacancies.slice(0, 4).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setGuestVacancyId(v.id)}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-blue-500/60 hover:bg-slate-900 cursor-pointer"
                  >
                    <Briefcase className="size-3.5 shrink-0 text-blue-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">{v.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {v.required_education ? `${v.required_education} · ` : ""}
                        {v.minimum_experience} yrs exp · Apply
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </BlurFade>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span>Peoplewise Enterprise ATS</span>
          <span>PostgreSQL · FastAPI · SWI-Prolog</span>
        </div>
      </section>

      {/* Right Authentication Form Panel */}
      <section className="relative flex flex-col justify-between px-6 py-6 sm:px-10 lg:col-span-6 xl:col-span-7">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              P
            </div>
            <span className="text-base font-bold tracking-tight">Peoplewise</span>
          </div>
          <ThemeToggle darkMode={darkMode} onToggle={onToggleDark} />
        </div>

        <BlurFade delay={0.08} className="mx-auto w-full max-w-md py-8">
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
                ? "Create an applicant profile, upload supporting documents, and apply for active roles."
                : "Enter your credentials to access the applicant portal, recruiter dashboard, or admin console."}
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
              <div className="mt-5 border-t border-border pt-4 lg:hidden">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span>Open vacancies</span>
                  <Badge variant="secondary">{publicVacancies.length}</Badge>
                </div>
                <div className="space-y-1.5">
                  {publicVacancies.slice(0, 3).map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 text-xs text-foreground">
                      <span>• {v.title} ({v.minimum_experience} yrs exp)</span>
                      <button
                        type="button"
                        onClick={() => setGuestVacancyId(v.id)}
                        className="font-medium text-primary hover:underline cursor-pointer"
                      >
                        Apply as Guest
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Role-protected access for Applicants, Recruiters, and Administrators.</span>
            </div>
          </div>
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
