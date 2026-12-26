import React from "react";
import { ChevronRight } from "lucide-react";

export function Breadcrumbs({
  items,
}: {
  items: { label: string; onClick?: () => void }[];
}) {
  return (
    <nav className="flex items-center gap-1.5 text-[13px]" aria-label="Breadcrumb">
      {items.map((item, idx) => {
        const last = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="size-3.5 text-muted-foreground/60" aria-hidden="true" />}
            {item.onClick && !last ? (
              <button
                type="button"
                onClick={item.onClick}
                className="font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {item.label}
              </button>
            ) : (
              <span className={last ? "font-semibold text-foreground" : "text-muted-foreground"}>
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
