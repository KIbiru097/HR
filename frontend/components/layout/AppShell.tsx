"use client";

import React, { useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { User } from "@/app/types";
import { NavItem, Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({
  navItems,
  activeTab,
  onSelectTab,
  breadcrumbs,
  user,
  darkMode,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  onToggleDark,
  onOpenPassword,
  onSignOut,
  topbarActions,
  children,
}: {
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  breadcrumbs: { label: string; onClick?: () => void }[];
  user: User;
  darkMode: boolean;
  globalSearch?: string;
  onGlobalSearchChange?: (val: string) => void;
  onGlobalSearchSubmit?: () => void;
  onToggleDark: () => void;
  onOpenPassword: () => void;
  onSignOut: () => void;
  topbarActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-card transition-all duration-200 motion-reduce:transition-none lg:block",
          sidebarCollapsed ? "w-[72px]" : "w-64"
        )}
      >
        <Sidebar
          items={navItems}
          activeId={activeTab}
          collapsed={sidebarCollapsed}
          user={user}
          onSelect={onSelectTab}
        />
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      <Drawer
        open={mobileMenuOpen}
        side="left"
        title="Navigation"
        eyebrow="Peoplewise ATS"
        onClose={() => setMobileMenuOpen(false)}
      >
        <div className="-m-6 h-full">
          <Sidebar
            items={navItems}
            activeId={activeTab}
            user={user}
            onSelect={(id) => {
              onSelectTab(id);
              setMobileMenuOpen(false);
            }}
          />
        </div>
      </Drawer>

      {/* Workspace Body */}
      <div
        className={cn(
          "flex min-h-screen flex-col transition-all duration-200 motion-reduce:transition-none",
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-64"
        )}
      >
        <Topbar
          breadcrumbs={breadcrumbs}
          user={user}
          darkMode={darkMode}
          sidebarCollapsed={sidebarCollapsed}
          globalSearch={globalSearch}
          onGlobalSearchChange={onGlobalSearchChange}
          onGlobalSearchSubmit={onGlobalSearchSubmit}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToggleDark={onToggleDark}
          onOpenPassword={onOpenPassword}
          onSignOut={onSignOut}
          actions={topbarActions}
        />

        <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>Peoplewise — Intelligent Human Resource Recruitment System</span>
          <span>SWI-Prolog decision support · Final hiring decisions remain with authorized HR staff</span>
        </footer>
      </div>
    </div>
  );
}
