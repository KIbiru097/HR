import React from "react";
import { Table } from "@/components/ui/table";

export function DataTable({
  maxHeightClass,
  footer,
  children,
}: {
  maxHeightClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
      <Table maxHeightClass={maxHeightClass}>{children}</Table>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          {footer}
        </div>
      )}
    </div>
  );
}
