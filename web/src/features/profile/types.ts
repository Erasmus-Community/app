export interface LocationFormValues {
  current_city: string;
  current_country: string;
  latitude: string;
  longitude: string;
  map_visibility: string;
  bio: string;
  /** Comma-separated in the form; sent as an array */
  languages: string;
  expertises: string[];
}

export interface ParticipantProject {
  id: number;
  title: string;
  project_type: string;
  key_action: string;
  venue_country?: string;
  starts_on?: string;
  ends_on?: string;
  description?: string;
  organization: { id: number; name: string };
}

export interface ParticipantProfileData {
  id: number;
  name: string;
  bio?: string;
  current_city?: string;
  current_country?: string;
  is_me: boolean;
  has_location: boolean;
  avatar_url?: string | null;
  organization?: { id: number; name: string; country: string } | null;
  projects: ParticipantProject[];
}
