import type { Project } from "../organization/types";

export interface OpportunityOrgRef {
  id: number;
  name: string;
  country: string;
}

export interface Opportunity extends Omit<Project, "participants"> {
  organization: OpportunityOrgRef;
  is_participant: boolean;
  is_owner: boolean;
  my_application: { id: number; status: "pending" | "accepted" | "declined" } | null;
}

export interface MyApplication {
  id: number;
  status: "pending" | "accepted" | "declined";
  message?: string | null;
  created_at: string;
  project: Omit<Project, "participants"> & { organization: OpportunityOrgRef };
}
