import React from "react";
import { Select } from "@/components/ui/input";
import { Vacancy } from "@/app/types";

export function VacancySelector({
  vacancies,
  value,
  onChange,
  placeholder = "Choose a vacancy",
  ariaLabel = "Select vacancy",
  className,
}: {
  vacancies: Vacancy[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <Select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      <option value="">{placeholder}</option>
      {vacancies.map((v) => (
        <option key={v.id} value={v.id}>
          {v.title}
        </option>
      ))}
    </Select>
  );
}
