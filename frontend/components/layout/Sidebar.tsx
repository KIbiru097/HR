"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { User } from "@/app/types";

export interface NavItem {
  id: string;
  label: string;
  group: "Overview" | "Recruitment" | "Insights" | "System";
  icon: React.ElementType;
  count?: number;
  adminOnly?: boolean;
}

const GROUPS: NavItem["group"][] = ["Overview", "Recruitment", "Insights", "System"];

export function Sidebar({
  items,
  activeId,
  collapsed = false,
  user,
  onSelect,
}: {
  items: NavItem[];
  activeId: string;
  collapsed?: boolean;
  user: User;
  onSelect: (id: string) => void;
}) {
  const visibleItems = items.filter((item) => !item.adminOnly || user.role === "administrator");

  return (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      {/* Brand */}
      <div className={cn("flex items-center gap-3 px-3 pb-6 pt-5", collapsed && "justify-center px-0")}>
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground shadow-xs">
          P
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold tracking-tight text-foreground">Peoplewise</div>
            <div className="text-[11px] font-medium text-muted-foreground">Enterprise ATS</div>
          </div>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5" aria-label="Primary navigation">
        {GROUPS.map((group) => {
          const groupItems = visibleItems.filter((item) => item.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {group}
                </div>
              )}
              {groupItems.map((item) => {
                const Icon = item.icon;
                const active = activeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors duration-150 cursor-pointer",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-accent text-accent-foreground font-semibold"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {active && (
                      <span
                        className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-primary"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className={cn("size-4 shrink-0", active && "text-primary")} aria-hidden="true" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate text-left">{item.label}</span>
                        {item.count !== undefined && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                              active
                                ? "bg-primary/15 text-primary dark:bg-primary/30 dark:text-blue-200"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {item.count}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Human Oversight Note */}
      {!collapsed && (
        <div className="mx-3 mb-4 rounded-xl border border-border bg-muted/50 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            <span>Human-Led Decisions</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            SWI-Prolog provides transparent scoring support. HR staff record final hiring outcomes.
          </p>
        </div>
      )}
    </div>
  );
}
