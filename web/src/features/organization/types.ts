import type { FundingStatus, ProjectPhase } from "./constants";

export interface Organization {
  id: number;
  name: string;
  country: string;
  status: "waitlisted" | "approved" | "rejected";
  oid?: string;
  website?: string;
  description?: string;
  key_actions: string[];
  expertises: string[];
  languages: string[];
  /** Erasmus+ priority keys (see CATEGORIES) */
  categories: string[];
}

/** A user's membership in an organization */
export interface Membership {
  id: number;
  organization: Organization;
  /** owner = registered/manages the org; participant = appeared in a past project */
  role: "owner" | "participant";
}

export interface ProjectParticipant {
  id: number;
  name: string;
  email: string;
  current_city?: string;
  current_country?: string;
}

export type RecruitmentStatus = "closed" | "open" | "urgent" | "full";

export interface Project {
  id: number;
  title: string;
  project_type: string;
  key_action: string;
  venue_country?: string;
  starts_on?: string;
  ends_on?: string;
  description?: string;
  recruitment_status: RecruitmentStatus;
  spots?: number | null;
  spots_left?: number | null;
  participants_count: number;
  objectives: string[];
  categories: string[];
  /** Derived from the dates on the server */
  phase: ProjectPhase;
  /** Set by the host NGO once a past project is wrapped up */
  concluded_at?: string | null;
  /** Grant application stage; only "approved" projects run and recruit */
  funding_status: FundingStatus;
  submission_deadline?: string | null;
  /** Link to the form on the application platform */
  application_url?: string | null;
  application_reference?: string | null;
  /** Keys of SUBMISSION_STEPS ticked off */
  submission_steps_done: string[];
  submitted_at?: string | null;
  decided_at?: string | null;
  /** Awarded grant, whole euros */
  grant_amount?: number | null;
  /** National Agency feedback */
  decision_note?: string | null;
  confirmed_partners_count: number;
  /** Present for members/partners; omitted for outsiders */
  participants?: ProjectParticipant[];
}

export interface ViewerPartnership {
  id: number;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "outgoing";
}

export interface OrgProfileResponse {
  organization: Organization;
  /** The viewer's role in this org, null if not a member */
  viewer_role: "owner" | "participant" | null;
  viewer_partnership: ViewerPartnership | null;
  can_request_partnership: boolean;
  projects: Project[];
}

export interface CreateProjectForm {
  title: string;
  project_type: string;
  key_action: string;
  venue_country: string;
  starts_on: string;
  ends_on: string;
  description: string;
  recruitment_status: RecruitmentStatus;
  spots: string;
  /** One objective per line */
  objectives: string;
  categories: string[];
  /** Only used when creating: "preparing" (an application) or "approved" (already funded) */
  funding_status: FundingStatus;
  submission_deadline: string;
  application_url: string;
}

export interface ProjectApplicationUser {
  id: number;
  name: string;
  email: string;
  current_city?: string;
  current_country?: string;
  languages: string[];
  expertises: string[];
}

export interface ProjectApplication {
  id: number;
  status: "pending" | "accepted" | "declined";
  message?: string | null;
  created_at: string;
  user: ProjectApplicationUser;
}
