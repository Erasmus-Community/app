// Keep in sync with server/src/routes/proposals.rs (AREAS, AUDIENCES, PRIORITIES, STATUSES).

export const PROPOSAL_AREAS: [string, string][] = [
  ["projects", "Projects & open calls"],
  ["participants", "Participants"],
  ["partners", "Partner discovery"],
  ["maps", "Maps"],
  ["dissemination", "Dissemination"],
  ["reputation", "Reputation"],
  ["admin", "Admin & reporting"],
  ["other", "Other"],
];

export const PROPOSAL_AUDIENCES: [string, string][] = [
  ["ngos", "NGOs"],
  ["participants", "Participants"],
  ["everyone", "Everyone"],
];

export const PROPOSAL_PRIORITIES: [string, string][] = [
  ["nice_to_have", "Nice to have"],
  ["important", "Important"],
  ["critical", "Critical"],
];

export const PROPOSAL_STATUSES: [string, string][] = [
  ["submitted", "Submitted"],
  ["under_review", "Under review"],
  ["planned", "Planned"],
  ["in_progress", "In progress"],
  ["shipped", "Shipped"],
  ["declined", "Declined"],
];

const lookup = (list: [string, string][]) => (value: string) =>
  list.find(([v]) => v === value)?.[1] ?? value;

export const areaLabel = lookup(PROPOSAL_AREAS);
export const audienceLabel = lookup(PROPOSAL_AUDIENCES);
export const priorityLabel = lookup(PROPOSAL_PRIORITIES);
export const statusLabel = lookup(PROPOSAL_STATUSES);

/** Badge modifier for a proposal status (matches .badge.open/.urgent/.pending). */
export const statusBadgeClass = (status: string): string =>
  status === "shipped" || status === "in_progress" || status === "planned"
    ? "badge open"
    : status === "declined"
      ? "badge urgent"
      : status === "under_review"
        ? "badge pending"
        : "badge";

export const priorityBadgeClass = (priority: string): string =>
  priority === "critical" ? "badge urgent" : priority === "important" ? "badge pending" : "badge";
