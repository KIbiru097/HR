# UI/UX Design Specification — Peoplewise Intelligent HR Recruitment System

This document describes the implemented frontend UI/UX architecture, design system, component hierarchy, role-based user flows, and accessibility standards in `frontend/`.

---

## 1. Design Direction & Aesthetic

- **Positioning:** Enterprise HR SaaS workspace inspired by modern talent-intelligence platforms (clean information hierarchy, generous whitespace, calm neutral surfaces, and transparent explainability).
- **Visual Restraint:** Avoids decorative neon gradients, excessive glow effects, and distracting motion. Animation is purposeful—used for numeric KPI feedback (`NumberTicker`), circular match gauges (`AnimatedCircularProgressBar`), subtle card/panel entry (`BlurFade`), and a muted interactive backdrop on authentication (`ShapeGrid`).
- **Human-in-the-Loop Clarity:** Automated scores are always visually paired with a separate **Mandatory Status** badge and explicit **Human review required** messaging so recruiters never mistake weighted scores for automated hiring decisions.

---

## 2. Design Tokens & Theme System

Defined in `frontend/app/globals.css` using Tailwind CSS v4 `@theme inline` and CSS custom properties. Theme state toggles `html.dark` and persists in `localStorage` (`hr_theme`).

### Color Palette (Navy, Blue & Slate Neutral)

| Token | Light Mode (`:root`) | Dark Mode (`html.dark`) | Usage |
| --- | --- | --- | --- |
| `--background` | `#f5f6f8` | `#0b1120` | Page canvas |
| `--foreground` | `#101827` | `#f1f5f9` | Primary headings and body copy |
| `--card` / `--popover` | `#ffffff` | `#101827` | Elevated panels, cards, modals |
| `--primary` | `#3559e0` | `#4f75f6` | Primary CTAs, active indicators, links |
| `--secondary` / `--muted` | `#eef0f4` / `#f1f3f6` | `#182235` | Subtle fills, table headers, track bars |
| `--muted-foreground` | `#64748b` | `#94a3b8` | Secondary labels, timestamps, metadata |
| `--accent` | `#eef2ff` | `#172554` | Active sidebar item, avatar & icon fills |
| `--accent-foreground` | `#2744b8` | `#c7d2fe` | Text on accent surfaces |
| `--destructive` | `#dc2626` | `#ef4444` | Decline, delete, archive, unmet states |
| `--border` / `--input` | `#e2e6ee` / `#cbd5e1` | `#1e293b` / `#334155` | Hairline borders and form controls |
| `--ring` | `#3559e0` | `#60a5fa` | Keyboard focus ring |

### Semantic Status Badges (`frontend/components/shared/StatusBadge.tsx` & `frontend/components/ui/badge.tsx`)
- **`success` (Emerald):** `matched`, `verified`, `qualified`, `completed`, `hired`, `offer_made`
- **`warning` (Amber):** `review_required`, `unverified`, `pending`, `submitted`, `under_review`, `scheduled`, `partial`
- **`info` (Blue):** `active`, `evaluation_completed`, `interview_scheduled`, `interview_completed`, `shortlisted`, `selected`
- **`destructive` (Red):** `unmet`, `missing`, `not_selected`, `cancelled`
- **`neutral` (Slate):** `draft`, `closed`, `archived`, `not_applicable`

### Typography & Elevation
- **Font Family:** `Inter` / `Geist`, falling back to `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`; monospace (`font-mono`) for Prolog rule identifiers (`rule_trace[].rule` and `requirement_details[].rule`).
- **Numeric Alignment:** `tabular-nums` applied to KPI counters, match percentages, progress readouts, and ranking columns.
- **Corner Radius:** `--radius: 0.75rem` (`12px`) for cards/panels, `rounded-lg` (`8px`) for buttons/inputs, `rounded-2xl` (`16px`) for modals, `rounded-full` for pills/badges.

---

## 3. Component Library & Architecture

Installed UI & visualization dependencies in `frontend/package.json`: `lucide-react`, `motion`, `recharts`, `clsx`, `tailwind-merge`, `class-variance-authority`.

### Reusable Primitives (`frontend/components/ui/`)
- **`Button`** (`button.tsx`): Variants `default`, `secondary`, `outline`, `ghost`, `destructive`, `link`; sizes `sm`, `default`, `lg`, `icon`.
- **`Card`** (`card.tsx`): `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
- **`Badge`** (`badge.tsx`): Pill badges with semantic variants (`default`, `secondary`, `outline`, `success`, `warning`, `destructive`, `info`, `neutral`).
- **`Input` / `Textarea` / `Select`** (`input.tsx`): Consistent `h-9` form controls with focus rings.
- **`Progress`** (`progress.tsx`): Accessible `role="progressbar"` bar with smooth transitions (`motion-reduce:transition-none`).
- **`Table`** (`table.tsx`): Responsive overflow-x table wrapper with optional sticky headers and row hover states.
- **`Dialog` & `Drawer`** (`dialog.tsx`, `drawer.tsx`): Accessible modals and slide-over drawers (`role="dialog"`, `aria-modal="true"`, Escape key dismissal, backdrop click close, focus trapping in `Dialog`).

### Layout, Shared, Magic UI & React Bits Components
- **Layout (`frontend/components/layout/`):** `AppShell`, `Sidebar`, `Topbar`, `PageHeader`, `Breadcrumbs`.
- **Shared (`frontend/components/shared/`):** `ConfirmDialog`, `DataTable`, `EmptyState`, `FilterBar`, `LoadingSkeleton`, `PasswordDialog`, `StatusBadge`, `ThemeToggle`, `Toast`.
- **Dashboard (`frontend/components/dashboard/`):** `MetricCard`, `AnalyticsPanel`, `ActivityFeed`.
- **Magic UI (`frontend/components/magicui/`):** `BentoGrid` & `BentoCard`, `NumberTicker`, `AnimatedCircularProgressBar`, `BlurFade`.
- **React Bits (`frontend/components/reactbits/`):** `ShapeGrid` interactive Canvas 2D square grid backdrop behind `AuthScreen`.

### Domain Screens (`frontend/components/portal/` & `frontend/components/recruitment/`)
- **`AuthScreen.tsx` & `GuestApplicationModal.tsx`:** Split enterprise sign-in / registration view paired with a live, searchable public careers board and a 3-step guest application wizard with CV drag-and-drop.
- **`ApplicantDashboard.tsx`:** Applicant self-service portal.
- **`HrDashboardApp.tsx`:** Main HR/Admin container coordinating `Overview`, `ApplicationsWorkspace`, `CandidateTable`, `CandidateEvaluationView`, `RankingWorkspace`, `VacancyWorkspace`, `ReportsWorkspace`, `AdminWorkspace`, and `CandidateDrawer`.

---

## 4. Screen-by-Screen UX Breakdown

### A. Public Careers Portal & Authentication (`components/portal/AuthScreen.tsx`, `GuestApplicationModal.tsx`)
- **Layout:** Responsive 12-column split grid with `ShapeGrid` and subtle ambient lighting on the left branded careers panel.
- **Left Column:** Brand header, SWI-Prolog badge, value-proposition cards (`Requirement Matrix`, `Human-Led Decisions`), and a live searchable **Public Careers Board** listing active vacancies from `GET /api/vacancies` with department tags, education/experience metadata, top skill pills, and per-role **Apply** CTAs.
- **Right Column:** Segmented **Sign in / Register** card, quick **Apply as Guest** card, theme toggle, and full mobile Open Positions list on smaller viewports.
- **3-Step Guest Application Wizard (`GuestApplicationModal.tsx`):** Guided stepper (`1. Candidate Info` → `2. Qualifications` → `3. CV & Submit`) using `Select`/`Textarea` controls, drag-and-drop PDF/DOCX CV dropzone, FastAPI `422` validation formatting, and confirmation receipt with a copyable `PW-...` reference code.

### B. Applicant Portal (`components/portal/ApplicantDashboard.tsx`)
- **Navigation:** Sticky header with 3 tabs (`Open Roles`, `My Applications`, `My Profile`), theme toggle, `PasswordDialog`, and sign-out.
- **Guided Profile Readiness Card:** Live `AnimatedCircularProgressBar` completion percentage computed from 5 checklist items (profile basics, skills/certs, education history, work experience, supporting document).
- **Open Roles Tab:** 2-column card grid showing title, minimum education/experience, status badge, and **Apply now** action.
- **My Applications Tab:** 7-step **Application Tracking Timeline** (`Submitted → Review → Evaluated → Interview → Shortlisted → Offer → Hired`, or terminal status card for `not_selected` / `withdrawn`).
- **My Profile Tab:** Core profile & skills/certifications editor, supporting document uploader (`.pdf`, `.docx`, `.txt`, max 5 MB), education/experience/project forms with verification badges, and account deletion guarded by `ConfirmDialog`.

### C. HR & Administrator Workspace (`components/recruitment/`)
- **Shell Navigation (`AppShell`, `Sidebar`, `Topbar`):** Collapsible desktop sidebar (`256px` ↔ `72px`) and mobile slide-over `Drawer`; global applicant search; theme toggle; profile menu; and **Add applicant** CTA.
- **Dashboard (`Overview` tab):** `BentoGrid` + `MetricCard` KPIs, `AnalyticsPanel` (pipeline & Prolog match score bar charts via Recharts), and `ActivityFeed` (recent applications & top ranked evaluations).
- **Applications (`ApplicationsWorkspace.tsx`):** Stage/vacancy/search filters, inline stage `<Select>`, **Evaluate** shortcut, **History** (`ApplicationHistoryDialog` with interviews, decisions, and recruiter notes), **Interview** (`ScheduleInterviewDialog`), **Offer**, **Hire**, and **Decline** (`DecisionDialog`).
- **Candidates & Evaluation (`CandidateTable.tsx`, `CandidateDrawer.tsx`, `CandidateEvaluationView.tsx`):**
  - Search, education/skill/status filters, **Anonymize** toggle (masks candidate identities across table, drawer, evaluation view, rankings, feed, and application dialogs), and multi-candidate **Compare (2–10)** selection.
  - `CandidateEvaluationView.tsx` embeds `MatchScore` (`AnimatedCircularProgressBar` + mandatory status + `explanation`), `EvaluationExplanation` (4 criterion cards + satisfied/unverified/missing badges), `RequirementMatrix` (evidence matrix + expandable Prolog `rule_trace` and per-requirement `rule` table), and live verification controls for skills, certifications, education, experience, projects, and downloadable documents (also accessible in `CandidateDrawer.tsx`).
- **Rankings (`RankingWorkspace.tsx`):** Sortable Prolog ranking table (`GET /api/vacancies/{id}/ranking`), CSV/PDF export, and side-by-side comparison cards.
- **Vacancies (`VacancyWorkspace.tsx`):** 6-section create/edit drawer with O\*NET 31.1 occupation skill chips, `verified_only` checkbox, and 4 weights totaling 100%, plus role details drawer.
- **Reports (`ReportsWorkspace.tsx`) & Administration (`AdminWorkspace.tsx`):** Recharts analytics (vacancy performance, score distribution, education distribution, qualification gaps), vacancy/applicant CSV & PDF exports, staff provisioning/activation, vacancy lifecycle controls, applicant archiving, and audit log filtering.

---

## 5. Accessibility, Responsiveness & Reduced Motion

- **Reduced Motion:** Both CSS (`@media (prefers-reduced-motion: reduce)`) and Motion (`<MotionConfig reducedMotion="user">`) honor OS reduced-motion settings; `NumberTicker`, `BlurFade`, `Progress`, `AnimatedCircularProgressBar`, and `ShapeGrid` disable or skip animations when reduced motion is preferred.
- **Keyboard & ARIA:** Every dialog supports `Escape` to close and `aria-modal="true"`; progress bars use `role="progressbar"` with `aria-valuenow`; icon-only buttons carry explicit `aria-label` attributes; focus rings use `:focus-visible`.
- **Responsive Breakpoints:** Collapsible sidebar hides below `md` (`768px`) in favor of a scrollable mobile tab bar; bento grids, forms, and comparison cards adapt smoothly from 1 to 4 columns.
