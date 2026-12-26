import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock, MinusCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const norm = status.toLowerCase();
  const display = label ?? status.replaceAll("_", " ");

  if (["matched", "verified", "qualified", "completed", "hired", "offer_made"].includes(norm)) {
    return (
      <Badge variant="success" className="capitalize">
        <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </Badge>
    );
  }

  if (["review_required", "unverified", "pending", "submitted", "under_review", "scheduled", "partial"].includes(norm)) {
    return (
      <Badge variant="warning" className="capitalize">
        <Clock className="size-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </Badge>
    );
  }

  if (["unmet", "missing", "not_selected", "cancelled"].includes(norm)) {
    return (
      <Badge variant="destructive" className="capitalize">
        {norm === "unmet" ? (
          <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
        ) : (
          <XCircle className="size-3 shrink-0" aria-hidden="true" />
        )}
        <span>{display}</span>
      </Badge>
    );
  }

  if (
    ["active", "evaluation_completed", "interview_scheduled", "interview_completed", "shortlisted", "selected"].includes(
      norm
    )
  ) {
    return (
      <Badge variant="info" className="capitalize">
        <Activity className="size-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </Badge>
    );
  }

  return (
    <Badge variant="neutral" className="capitalize">
      <MinusCircle className="size-3 shrink-0" aria-hidden="true" />
      <span>{display}</span>
    </Badge>
  );
}
