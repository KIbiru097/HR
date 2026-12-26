"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, KeyRound, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { User } from "@/app/types";
import { Breadcrumbs } from "./Breadcrumbs";

export function Topbar({
  breadcrumbs,
  user,
  darkMode,
  sidebarCollapsed,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  onToggleSidebar,
  onOpenMobileMenu,
  onToggleDark,
  onOpenPassword,
  onSignOut,
  actions,
}: {
  breadcrumbs: { label: string; onClick?: () => void }[];
  user: User;
  darkMode: boolean;
  sidebarCollapsed: boolean;
  globalSearch?: string;
  onGlobalSearchChange?: (val: string) => void;
  onGlobalSearchSubmit?: () => void;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onToggleDark: () => void;
  onOpenPassword: () => void;
  onSignOut: () => void;
  actions?: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  const initials = user.full_name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="outline"
          size="icon"
          className="lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="hidden lg:inline-flex"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </Button>
        <div className="hidden sm:block">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {onGlobalSearchChange && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onGlobalSearchSubmit?.();
            }}
            className="relative hidden md:block"
          >
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              aria-label="Search applicants globally"
              value={globalSearch ?? ""}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="Search applicants…"
              className="w-56 pl-9 pr-8 lg:w-64"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => onGlobalSearchChange("")}
                aria-label="Clear search"
                className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </form>
        )}

        {actions}

        <ThemeToggle darkMode={darkMode} onToggle={onToggleDark} />

        {/* User Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1.5 text-left transition-colors hover:bg-muted cursor-pointer"
          >
            <div className="flex size-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
              {initials}
            </div>
            <div className="hidden text-left xl:block">
              <div className="max-w-[120px] truncate text-xs font-semibold text-foreground">{user.full_name}</div>
              <div className="text-[11px] text-muted-foreground capitalize">{user.role}</div>
            </div>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
            >
              <div className="border-b border-border px-3 py-2.5">
                <div className="truncate text-sm font-semibold">{user.full_name}</div>
                <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                <div className="mt-1.5">
                  <Badge variant="info" className="capitalize">
                    {user.role}
                  </Badge>
                </div>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenPassword();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted cursor-pointer"
                >
                  <KeyRound className="size-4 text-muted-foreground" />
                  Change password
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <LogOut className="size-4" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
