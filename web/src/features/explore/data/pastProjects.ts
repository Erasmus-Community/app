// Completed (fictional) projects — used for organisation track records and participant mobility history.

export interface PastProject {
  id: number;
  title: string;
  action: string;
  project_type: string;
  host_id: number;
  partner_ids: number[];
  venue_city: string;
  venue_country: string;
  /** [longitude, latitude] */
  venue: [number, number];
  starts_on: string;
  ends_on: string;
  participants: number;
  themes: string[];
  summary: string;
  outcome?: string;
  competences: string[];
  emoji: string;
}

export const PAST_PROJECTS: PastProject[] = [
  {
    id: 201, title: "Surf the Change", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 1, partner_ids: [9, 10, 11, 17], venue_city: "Peniche", venue_country: "PT", venue: [-9.38, 39.36],
    starts_on: "2026-07-06", ends_on: "2026-07-15", participants: 30,
    themes: ["sustainability", "sport", "outdoor"],
    summary: "Surfing lessons as a metaphor for resilience, plus a coastal clean-up mapping 120 kg of litter.",
    outcome: "Open data map of beach litter shared with the municipality.",
    competences: ["personal", "citizenship", "stem"], emoji: "🏄",
  },
  {
    id: 202, title: "Voices in the Air: Community Radio", action: "KA153-YOU", project_type: "training_course",
    host_id: 2, partner_ids: [9, 11, 14, 15, 16], venue_city: "Leipzig", venue_country: "DE", venue: [12.37, 51.34],
    starts_on: "2025-10-13", ends_on: "2025-10-20", participants: 24,
    themes: ["media_literacy", "migration"],
    summary: "Youth workers learnt to set up community radio with newcomer youth.",
    outcome: "12 podcast pilots produced; toolkit published under CC-BY.",
    competences: ["digital", "literacy", "multilingual"], emoji: "🎙️",
  },
  {
    id: 203, title: "Peaks of Courage", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 3, partner_ids: [11, 12, 14, 19, 20], venue_city: "Zakopane", venue_country: "PL", venue: [19.95, 49.3],
    starts_on: "2025-08-04", ends_on: "2025-08-12", participants: 32,
    themes: ["outdoor", "mental_health"],
    summary: "Hiking, climbing and reflection circles for young people leaving care.",
    competences: ["personal", "entrepreneurship"], emoji: "⛰️",
  },
  {
    id: 204, title: "Slow Food, Fast Change", action: "KA153-YOU", project_type: "training_course",
    host_id: 4, partner_ids: [9, 10, 13, 20], venue_city: "Bologna", venue_country: "IT", venue: [11.34, 44.49],
    starts_on: "2026-03-09", ends_on: "2026-03-15", participants: 22,
    themes: ["food", "sustainability", "employability"],
    summary: "Training course on zero-waste community kitchens as inclusion spaces.",
    outcome: "Recipe-book of 30 zero-waste dishes from 8 countries.",
    competences: ["entrepreneurship", "cultural", "stem"], emoji: "🍝",
  },
  {
    id: 205, title: "Vote Like You Mean It", action: "KA154-YOU", project_type: "youth_exchange",
    host_id: 5, partner_ids: [10, 12, 17, 18], venue_city: "Tartu", venue_country: "EE", venue: [26.72, 58.38],
    starts_on: "2024-05-13", ends_on: "2024-05-19", participants: 40,
    themes: ["european_awareness", "human_rights"],
    summary: "Simulated European Parliament ahead of the 2024 elections.",
    outcome: "Youth manifesto delivered to 6 MEP candidates.",
    competences: ["citizenship", "literacy", "multilingual"], emoji: "🗳️",
  },
  {
    id: 206, title: "Coaching Without Limits", action: "KA153-YOU", project_type: "job_shadowing",
    host_id: 6, partner_ids: [9, 18, 20], venue_city: "Seville", venue_country: "ES", venue: [-5.98, 37.39],
    starts_on: "2025-04-07", ends_on: "2025-04-11", participants: 6,
    themes: ["sport", "disability"],
    summary: "Job shadowing for coaches in adapted sports.",
    competences: ["personal", "cultural"], emoji: "🏀",
  },
  {
    id: 207, title: "Walls that Talk", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 7, partner_ids: [14, 15, 16, 19], venue_city: "Szentendre", venue_country: "HU", venue: [19.07, 47.67],
    starts_on: "2025-06-16", ends_on: "2025-06-24", participants: 36,
    themes: ["arts_culture", "peace"],
    summary: "Four murals on peace and memory co-designed with local residents.",
    outcome: "Murals now part of the town's street-art walking tour.",
    competences: ["cultural", "citizenship", "personal"], emoji: "🎨",
  },
  {
    id: 208, title: "Safe Spaces Online", action: "KA153-YOU", project_type: "training_course",
    host_id: 8, partner_ids: [12, 17, 18, 5], venue_city: "Turku", venue_country: "FI", venue: [22.27, 60.45],
    starts_on: "2026-02-02", ends_on: "2026-02-08", participants: 26,
    themes: ["mental_health", "youth_work"],
    summary: "Digital youth work and moderation of safe online spaces.",
    competences: ["digital", "personal"], emoji: "🛡️",
  },
  {
    id: 209, title: "Rights Here, Rights Now", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 11, partner_ids: [1, 2, 7, 15], venue_city: "Warsaw", venue_country: "PL", venue: [21.01, 52.23],
    starts_on: "2024-09-09", ends_on: "2024-09-17", participants: 30,
    themes: ["human_rights", "intercultural"],
    summary: "Human-rights education with Compass methods and a living library.",
    competences: ["citizenship", "multilingual"], emoji: "✊",
  },
  {
    id: 210, title: "Spree Summer Academy", action: "KA153-YOU", project_type: "training_course",
    host_id: 12, partner_ids: [1, 3, 5, 8, 18], venue_city: "Berlin", venue_country: "DE", venue: [13.4, 52.52],
    starts_on: "2024-07-01", ends_on: "2024-07-08", participants: 28,
    themes: ["youth_work", "lgbtqi"],
    summary: "Training for facilitators on inclusive group dynamics.",
    competences: ["personal", "citizenship", "literacy"], emoji: "🌈",
  },
  {
    id: 211, title: "Green Roots Valencia", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 20, partner_ids: [3, 4, 6, 9], venue_city: "Valencia", venue_country: "ES", venue: [-0.38, 39.47],
    starts_on: "2025-09-15", ends_on: "2025-09-23", participants: 28,
    themes: ["sustainability", "entrepreneurship"],
    summary: "Young people prototyped green micro-businesses in La Huerta.",
    competences: ["entrepreneurship", "stem"], emoji: "🌿",
  },
  {
    id: 212, title: "Bridges over the Sava", action: "ESC30", project_type: "volunteering",
    host_id: 19, partner_ids: [2, 3, 7], venue_city: "Zagreb", venue_country: "HR", venue: [15.98, 45.81],
    starts_on: "2024-02-01", ends_on: "2024-11-30", participants: 4,
    themes: ["peace", "sustainability"],
    summary: "10-month ESC volunteering in peace education and river restoration.",
    competences: ["personal", "multilingual", "citizenship"], emoji: "🌉",
  },
  {
    id: 213, title: "Island Light Retreat", action: "KA153-YOU", project_type: "training_course",
    host_id: 8, partner_ids: [17, 12], venue_city: "Turku", venue_country: "FI", venue: [22.27, 60.45],
    starts_on: "2023-11-06", ends_on: "2023-11-12", participants: 24,
    themes: ["mental_health"],
    summary: "Burnout prevention for youth workers in the archipelago.",
    competences: ["personal"], emoji: "🌅",
  },
  {
    id: 214, title: "Amsterdam Fact-Check Lab", action: "KA152-YOU", project_type: "youth_exchange",
    host_id: 18, partner_ids: [1, 5, 12, 6], venue_city: "Amsterdam", venue_country: "NL", venue: [4.9, 52.37],
    starts_on: "2026-04-13", ends_on: "2026-04-20", participants: 30,
    themes: ["media_literacy", "european_awareness"],
    summary: "Fact-checking challenges and a newsroom simulation.",
    competences: ["digital", "literacy", "citizenship"], emoji: "🔎",
  },
  {
    id: 215, title: "Danube Beats", action: "ESC31", project_type: "solidarity_project",
    host_id: 7, partner_ids: [], venue_city: "Szentendre", venue_country: "HU", venue: [19.07, 47.67],
    starts_on: "2026-05-01", ends_on: "2026-08-31", participants: 8,
    themes: ["arts_culture"],
    summary: "Local solidarity project: free music workshops for children.",
    competences: ["cultural", "entrepreneurship"], emoji: "🥁",
  },
  {
    id: 216, title: "Ocean Literacy Volunteering", action: "ESC30", project_type: "volunteering",
    host_id: 1, partner_ids: [9, 12, 17], venue_city: "Peniche", venue_country: "PT", venue: [-9.38, 39.36],
    starts_on: "2025-02-01", ends_on: "2025-09-30", participants: 6,
    themes: ["sustainability", "outdoor"],
    summary: "8-month ESC volunteering at the marine education centre.",
    competences: ["multilingual", "stem", "personal"], emoji: "🐬",
  },
];

export const findPastProject = (id: number) => PAST_PROJECTS.find((p) => p.id === id);
