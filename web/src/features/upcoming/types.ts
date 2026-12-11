// Frontend-only concept: these shapes are backed by mockData.ts, not the API yet.

export interface Traveller {
  id: number;
  name: string;
  organization: string;
  organization_id?: number;
  home_city: string;
  home_country: string;
  /** [longitude, latitude] */
  home: [number, number];
  status: "confirmed" | "booked" | "pending";
}

export interface UpcomingProject {
  id: number;
  title: string;
  description: string;
  host_organization: string;
  host_id: number;
  key_action: string;
  project_type: string;
  venue_city: string;
  venue_country: string;
  /** [longitude, latitude] */
  venue: [number, number];
  starts_on: string;
  ends_on: string;
  spots: number;
  /** When urgent: deadline for filling the missing places */
  urgent_until?: string;
  /** Countries still needed to complete the partner mix */
  needed_from?: string[];
  languages: string[];
  travellers: Traveller[];
}
