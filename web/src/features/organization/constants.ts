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
