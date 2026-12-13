import type { Project } from "../organization/types";

export type ConsortiumStatus = "invited" | "confirmed" | "declined";

export interface ConsortiumPartner {
  organization: { id: number; name: string; country: string };
  status: ConsortiumStatus;
  message?: string | null;
}

/** GET /api/v1/me/project_invitations */
export interface ProjectInvitation {
  status: ConsortiumStatus;
  message?: string | null;
  created_at: string;
  organization_id: number;
  project: Pick<Project, "id" | "title" | "key_action" | "project_type" | "funding_status" | "submission_deadline" | "starts_on"> & {
    organization: { id: number; name: string; country: string };
  };
}

/** GET /api/v1/projects/:id */
export interface ProjectDetail extends Project {
  organization: { id: number; name: string; country: string; website?: string | null };
  is_owner: boolean;
  is_participant: boolean;
  my_application: { id: number; status: "pending" | "accepted" | "declined" } | null;
  partners: ConsortiumPartner[];
  /** The viewer's own org in the consortium, when invited */
  viewer_partner: { organization_id: number; status: ConsortiumStatus } | null;
}
