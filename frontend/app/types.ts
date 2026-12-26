export type Applicant = {
  id: number;
  full_name: string;
  email: string;
  education_level: string;
  field_of_study: string | null;
  experience_years: number;
  profile_verified: boolean;
  skills: string[];
  certifications: string[];
};

export type Vacancy = {
  id: number;
  title: string;
  status: string;
  required_education: string | null;
  minimum_experience: number;
  description?: string | null;
  department?: string | null;
  employment_type?: string;
  education_field?: string | null;
  requirements?: VacancyRequirement[];
};

export type VacancyRequirement = {
  category: string;
  value: string;
  mandatory: boolean;
  verified_only: boolean;
  weight?: number;
};

export type VacancyDetail = Vacancy & {
  description: string | null;
  department: string | null;
  employment_type: string;
  application_deadline: string | null;
  education_field: string | null;
  education_weight: number;
  experience_weight: number;
  skills_weight: number;
  certifications_weight: number;
  requirements: VacancyRequirement[];
};

export type RequirementDetail = {
  category: string;
  value: string;
  mandatory: boolean;
  verified_only?: boolean;
  weight?: number;
  status: string;
  rule?: string;
};

export type RuleTraceEntry = {
  criterion: string;
  applicable: boolean;
  status: string;
  rule: string;
  configured_weight: number;
  normalized_weight: number;
  criterion_score: number;
  weighted_contribution: number;
  evidence_summary: string;
};

export type Evaluation = {
  id: number;
  result: {
    overall_score: number;
    criterion_scores?: Record<string, number>;
    configured_weights?: Record<string, number>;
    requirement_details?: RequirementDetail[];
    rule_trace?: RuleTraceEntry[];
    mandatory_requirements_status: string;
    explanation: string;
    human_review_required: boolean;
  };
};

export type User = {
  id: number;
  full_name: string;
  email: string;
  role: string;
};

export type Application = {
  id: number;
  applicant_id: number;
  applicant_name: string;
  vacancy_id: number;
  vacancy_title: string;
  status: string;
  cover_note?: string | null;
  submitted_at: string;
};

export type Ranking = {
  applicant_id: number;
  applicant_name: string;
  score: number;
  criterion_scores?: Record<string, number>;
  configured_weights?: Record<string, number>;
  requirement_details?: RequirementDetail[];
  rule_trace?: RuleTraceEntry[];
  mandatory_requirements_status: string;
  explanation: string;
  application_status: string;
  rank: number;
};

export type Statistics = {
  total_applicants: number;
  active_vacancies: number;
  total_applications: number;
  evaluated_applicants: number;
  pending_applications: number;
  status_distribution?: Record<string, number>;
};

export type DocumentItem = {
  id: number;
  filename: string;
  size_bytes: number;
  uploaded_at: string;
};

export type ApplicantProfile = {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  location: string | null;
  summary: string | null;
  education_level: string;
  field_of_study: string | null;
  experience_years: number;
  profile_verified: boolean;
  skills: { name: string; verified: boolean }[];
  certifications: { name: string; verified: boolean }[];
  education: {
    id: number;
    institution: string;
    qualification: string;
    field_of_study: string;
    start_year: number | null;
    end_year: number | null;
    verified: boolean;
  }[];
  experience: {
    id: number;
    employer: string;
    job_title: string;
    description: string | null;
    start_date?: string | null;
    end_date?: string | null;
    relevant: boolean;
    verified: boolean;
  }[];
  projects: {
    id: number;
    title: string;
    description: string | null;
    url: string | null;
    technologies: string | null;
    verified: boolean;
  }[];
};

export type StaffUser = User & { is_active: boolean; created_at: string };

export type AuditEntry = {
  id: number;
  actor_id: number | null;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
};

export type AdminVacancy = {
  id: number;
  title: string;
  status: string;
  department: string | null;
  employment_type: string;
};

export type InterviewRecord = {
  id: number;
  scheduled_at: string;
  notes: string | null;
  outcome: string | null;
  interviewer_id: number;
};

export type DecisionRecord = {
  id: number;
  decision: string;
  reason: string;
  actor: string;
  created_at: string;
};

export type RecruiterNote = {
  id: number;
  body: string;
  author: string;
  created_at: string;
};

export type ComparisonResult = {
  applicant_id: number;
  applicant_name: string;
  overall_score: number;
  criterion_scores?: Record<string, number>;
  configured_weights?: Record<string, number>;
  requirement_details?: RequirementDetail[];
  rule_trace?: RuleTraceEntry[];
  mandatory_requirements_status: string;
  explanation: string;
  human_review_required?: boolean;
};

export type DatasetOccupation = {
  project_role: string;
  onet_soc_code: string;
  onet_occupation: string;
};

export type DatasetSkill = {
  category: "software" | "essential";
  skill: string;
  hot_technology: string;
  in_demand: string;
  importance: string;
};

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = typeof window === "undefined" ? null : localStorage.getItem("hr_access_token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json();
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  const token = typeof window === "undefined" ? null : localStorage.getItem("hr_access_token");
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail ?? "Download failed");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
