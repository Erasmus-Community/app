import type { Organization } from "../organization/types";

export interface PartnerOrgRef {
  id: number;
  name: string;
  country: string;
  expertises: string[];
  key_actions: string[];
}

export interface PartnershipEntry {
  id: number;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "outgoing";
  message?: string | null;
  created_at: string;
  organization: PartnerOrgRef;
}

export interface PartnershipsResponse {
  organization_id: number;
  partners: PartnershipEntry[];
  incoming: PartnershipEntry[];
  outgoing: PartnershipEntry[];
}

export interface PartnershipRef {
  id: number;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "outgoing";
}

export interface DirectoryOrg extends Organization {
  is_mine: boolean;
  partnership: PartnershipRef | null;
}
