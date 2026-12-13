export const KEY_ACTIONS: string[] = ["KA1", "KA2", "KA3"];

export const EXPERTISES: string[] = [
  "youth",
  "sport",
  "digital",
  "inclusion",
  "environment",
  "culture",
  "education",
  "health",
  "entrepreneurship",
  "rural",
];

export const PROJECT_TYPES: [string, string][] = [
  ["youth_exchange", "Youth exchange"],
  ["training_course", "Training course"],
  ["job_shadowing", "Job shadowing"],
  ["strategic_partnership", "Strategic partnership"],
  ["other", "Other"],
];

export const projectTypeLabel = (type: string): string =>
  PROJECT_TYPES.find(([t]) => t === type)?.[1] ?? type.replace(/_/g, " ");

export const RECRUITMENT_STATUSES: [string, string][] = [
  ["closed", "Not recruiting"],
  ["open", "Open call"],
  ["urgent", "Urgent — participants needed"],
  ["full", "Full"],
];

export const recruitmentLabel = (status: string): string =>
  RECRUITMENT_STATUSES.find(([s]) => s === status)?.[1] ?? status;

/** CSS badge modifier for a recruitment status (matches .badge.open/.urgent/.pending) */
export const recruitmentBadgeClass = (status: string): string =>
  status === "open" ? "badge open" : status === "urgent" ? "badge urgent" : status === "full" ? "badge pending" : "badge";

/** Erasmus+ priority areas (mirrors `models::CATEGORIES`) */
export const CATEGORIES: [string, string][] = [
  ["inclusion", "Inclusion & diversity"],
  ["green", "Environment & climate"],
  ["digital", "Digital transformation"],
  ["participation", "Participation & democracy"],
  ["health_sport", "Health & sport"],
  ["culture", "Culture & heritage"],
  ["employability", "Employability & skills"],
  ["education", "Education & training"],
];

export const categoryLabel = (key: string): string =>
  CATEGORIES.find(([k]) => k === key)?.[1] ?? key;

export type ProjectPhase = "draft" | "upcoming" | "ongoing" | "past";

export const PHASE_LABELS: Record<ProjectPhase, string> = {
  draft: "Dates to be set",
  upcoming: "Upcoming",
  ongoing: "Happening now",
  past: "Past",
};

/** CSS badge modifier for a project phase */
export const phaseBadgeClass = (phase: ProjectPhase): string =>
  phase === "ongoing" ? "badge urgent" : phase === "upcoming" ? "badge open" : "badge";

export type FundingStatus = "preparing" | "submitted" | "approved" | "rejected";

export const FUNDING_LABELS: Record<FundingStatus, string> = {
  preparing: "Preparing application",
  submitted: "Awaiting decision",
  approved: "Funded",
  rejected: "Not funded",
};

export const fundingBadgeClass = (status: FundingStatus): string =>
  status === "approved" ? "badge open" : status === "rejected" ? "badge urgent" : "badge pending";

/** Pre-submission checklist (mirrors `models::SUBMISSION_STEPS`) */
export const SUBMISSION_STEPS: [string, string, string][] = [
  ["concept", "Concept & objectives", "Needs analysis, objectives and activities agreed with partners"],
  ["mandates", "Mandate letters", "Signed mandates from every partner organization"],
  ["budget", "Budget", "Unit costs, travel distance bands and inclusion support calculated"],
  ["timetable", "Activity timetable", "Dates and programme for each activity"],
  ["form", "Application form", "Form completed on the Erasmus+ application platform"],
  ["declaration", "Declaration of honour", "Signed by the legal representative and attached"],
];

export const formatEuros = (n: number): string =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
