import * as React from "react";
import { cn } from "@/lib/utils";

export function Table({
  className,
  maxHeightClass,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement> & { maxHeightClass?: string }) {
  return (
    <div className={cn("relative w-full overflow-x-auto", maxHeightClass && "overflow-y-auto", maxHeightClass)}>
      <table className={cn("w-full caption-bottom text-[13px] text-left", className)} {...props} />
    </div>
  );
}

export function TableHeader({
  className,
  sticky = false,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement> & { sticky?: boolean }) {
  return (
    <thead
      className={cn(
        "border-y border-border bg-muted/70 [&_tr]:border-b",
        sticky && "sticky top-0 z-10 bg-card/95 backdrop-blur-xs",
        className
      )}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("border-b border-border transition-colors hover:bg-muted/40", className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "h-10 px-4 text-left align-middle text-[12px] font-semibold tracking-wide text-muted-foreground uppercase whitespace-nowrap",
        className
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-4 py-3.5 align-middle text-[13px] text-foreground", className)} {...props} />;
}
