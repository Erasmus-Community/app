export type ProposalArea =
  | "projects"
  | "participants"
  | "partners"
  | "maps"
  | "dissemination"
  | "reputation"
  | "admin"
  | "other";
export type ProposalAudience = "ngos" | "participants" | "everyone";
export type ProposalPriority = "nice_to_have" | "important" | "critical";
export type ProposalStatus =
  | "submitted"
  | "under_review"
  | "planned"
  | "in_progress"
  | "shipped"
  | "declined";

export interface FeatureProposal {
  id: number;
  title: string;
  area: ProposalArea;
  audience: ProposalAudience;
  priority: ProposalPriority;
  problem: string;
  solution: string;
  user_stories: string[];
  acceptance_criteria: string[];
  status: ProposalStatus;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
  organization: { id: number; name: string; country: string };
  author: { id: number; name: string };
  votes_count: number;
  voted: boolean;
  is_mine: boolean;
  can_edit: boolean;
  can_vote: boolean;
}

export interface ProposalForm {
  title: string;
  area: ProposalArea | "";
  audience: ProposalAudience;
  priority: ProposalPriority;
  problem: string;
  solution: string;
  user_stories: string[];
  acceptance_criteria: string[];
}
