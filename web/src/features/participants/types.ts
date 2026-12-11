export interface DirectoryParticipant {
  id: number;
  name: string;
  current_city?: string;
  current_country?: string;
  languages: string[];
  expertises: string[];
  projects_count: number;
  is_me: boolean;
  organization: { id: number; name: string; country: string } | null;
}
