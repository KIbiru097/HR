"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { ApplicantDashboard } from "@/components/portal/ApplicantDashboard";
import { AuthScreen } from "@/components/portal/AuthScreen";
import { HrDashboardApp } from "@/components/recruitment/HrDashboardApp";
import { Toast } from "@/components/shared/Toast";
import { User, Vacancy, request } from "./types";

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [publicVacancies, setPublicVacancies] = useState<Vacancy[]>([]);
  const [darkMode, setDarkMode] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const savedTheme = localStorage.getItem("hr_theme");
    const isDark = savedTheme === "dark";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  function toggleDarkMode() {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem("hr_theme", next ? "dark" : "light");
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }

  const refreshVacancies = useCallback(async () => {
    const jobs = await request<Vacancy[]>("/api/vacancies");
    setVacancies(jobs);
    setPublicVacancies(jobs);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("hr_access_token");
    request<Vacancy[]>("/api/vacancies")
      .then((jobs) => {
        setPublicVacancies(jobs);
        setVacancies(jobs);
      })
      .catch(() => setPublicVacancies([]));

    if (!token) {
      setAuthChecked(true);
      return;
    }

    request<User>("/api/auth/me")
      .then(setUser)
      .catch(() => localStorage.removeItem("hr_access_token"))
      .finally(() => setAuthChecked(true));
  }, []);

  function handleAuthenticated(token: string, authedUser: User) {
    localStorage.setItem("hr_access_token", token);
    setUser(authedUser);
    setAuthChecked(true);
    refreshVacancies().catch(() => {});
  }

  function signOut() {
    localStorage.removeItem("hr_access_token");
    setUser(null);
    setNotice("");
    setError("");
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-6 py-5 shadow-sm">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
            p
          </div>
          <div>
            <div className="text-base font-bold tracking-tight">peoplewise</div>
            <div className="text-xs text-muted-foreground">Loading recruitment workspace…</div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {!user ? (
        <AuthScreen
          publicVacancies={publicVacancies}
          darkMode={darkMode}
          onToggleDark={toggleDarkMode}
          onAuthenticated={handleAuthenticated}
        />
      ) : user.role === "applicant" ? (
        <ApplicantDashboard
          user={user}
          vacancies={vacancies}
          darkMode={darkMode}
          onToggleDark={toggleDarkMode}
          onSignOut={signOut}
          onRefresh={refreshVacancies}
          onNotice={setNotice}
          onError={setError}
        />
      ) : (
        <HrDashboardApp
          user={user}
          vacancies={vacancies}
          darkMode={darkMode}
          onToggleDark={toggleDarkMode}
          onSignOut={signOut}
          onRefreshVacancies={refreshVacancies}
          onNotice={setNotice}
          onError={setError}
        />
      )}

      <Toast
        error={error}
        notice={notice}
        onClearError={() => setError("")}
        onClearNotice={() => setNotice("")}
      />
    </MotionConfig>
  );
}
