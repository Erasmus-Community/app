// Reference taxonomies for the Erasmus+ / European Solidarity Corps mock profiles.
//
// Sourced from public programme documentation (researched Nov 2026):
//  - Organisation ID (OID, "E1…") for National-Agency actions, 9-digit PIC for centralised actions
//    https://erasmus-plus.ec.europa.eu/programme-guide/part-c/how-to-apply/step-1-registration
//  - Erasmus accreditation in youth (KA150)
//    https://erasmus-plus.ec.europa.eu/programme-guide/part-b/key-action-1/erasmus-accreditation-youth
//  - ESC Quality Label roles (host / support / lead)
//    https://youth.europa.eu/solidarity/organisations/quality-label_en
//  - Youthpass / 2018 Key Competences for Lifelong Learning
//    https://www.youthpass.eu/en/help/faqs/keycompetences
//  - Inclusion: barriers faced by participants with fewer opportunities
//    https://erasmus-plus.ec.europa.eu/inclusion/barriers-and-solutions
//  - Travel distance bands + green travel unit costs (KA152-YOU annex 3, 2024+ rates; check the current NA annex)
//  - SALTO Otlas partner-finding profiles (themes, target groups, partner connections)
//    https://www.salto-youth.net/tools/otlas-partner-finding/

export type Pair = [value: string, label: string];

export const ORG_TYPES: Pair[] = [
  ["ngo", "Non-governmental organisation / association"],
  ["informal_group", "Informal group of young people"],
  ["youth_council", "Youth council"],
  ["foundation", "Foundation"],
  ["social_enterprise", "Social enterprise"],
  ["public_local", "Public body (local)"],
  ["public_regional", "Public body (regional)"],
  ["school", "School / educational institute"],
  ["hei", "Higher education institution"],
  ["sme", "Small or medium-sized enterprise"],
  ["sport_club", "Sport club"],
  ["network", "European youth network"],
];

export interface AccreditationDef {
  key: string;
  label: string;
  short: string;
  description: string;
  tone: "blue" | "green" | "amber" | "purple";
}

export const ACCREDITATIONS: AccreditationDef[] = [
  {
    key: "ka150",
    label: "Erasmus accreditation in youth",
    short: "Erasmus Youth Accredited",
    description:
      "Simplified access to KA1 youth funding (youth exchanges, youth worker mobility) for the 2021–2027 period, against the Erasmus Youth quality standards.",
    tone: "blue",
  },
  {
    key: "esc_host",
    label: "ESC Quality Label — Host",
    short: "ESC Host",
    description: "Designs the programme of activities and supports volunteers in all phases of their stay.",
    tone: "green",
  },
  {
    key: "esc_support",
    label: "ESC Quality Label — Support",
    short: "ESC Support",
    description: "Prepares and trains volunteers before departure, mediates with host organisations, supports them on return.",
    tone: "green",
  },
  {
    key: "esc_lead",
    label: "ESC Quality Label — Lead",
    short: "ESC Lead",
    description: "Applies for and coordinates European Solidarity Corps volunteering projects.",
    tone: "purple",
  },
  {
    key: "ka120",
    label: "Erasmus accreditation (adult / school / VET)",
    short: "KA120 Accredited",
    description: "Accredited for mobility in adult education, school education or vocational training.",
    tone: "amber",
  },
];

export const accreditation = (key: string) => ACCREDITATIONS.find((a) => a.key === key);

export interface ActionDef {
  code: string;
  label: string;
  family: "KA1" | "KA2" | "KA3" | "ESC";
}

export const ACTIONS: ActionDef[] = [
  { code: "KA152-YOU", label: "Youth exchanges", family: "KA1" },
  { code: "KA153-YOU", label: "Mobility of youth workers", family: "KA1" },
  { code: "KA154-YOU", label: "Youth participation activities", family: "KA1" },
  { code: "KA155-YOU", label: "DiscoverEU inclusion action", family: "KA1" },
  { code: "KA210-YOU", label: "Small-scale partnerships", family: "KA2" },
  { code: "KA220-YOU", label: "Cooperation partnerships", family: "KA2" },
  { code: "KA3-YT", label: "European Youth Together", family: "KA3" },
  { code: "ESC30", label: "ESC volunteering projects", family: "ESC" },
  { code: "ESC31", label: "ESC solidarity projects", family: "ESC" },
];

export const action = (code: string) => ACTIONS.find((a) => a.code === code);

/** Horizontal priorities of the 2021–2027 programme. */
export const PRIORITIES: Pair[] = [
  ["inclusion", "Inclusion & diversity"],
  ["digital", "Digital transformation"],
  ["green", "Environment & climate"],
  ["participation", "Participation in democratic life"],
];

export const PRIORITY_ICON: Record<string, string> = {
  inclusion: "🤝",
  digital: "💻",
  green: "🌱",
  participation: "🗳️",
};

/** Otlas-style "focused on" themes. */
export const THEMES: Pair[] = [
  ["non_formal_learning", "Non-formal learning"],
  ["intercultural", "Intercultural dialogue"],
  ["human_rights", "Human rights"],
  ["gender_equality", "Gender equality"],
  ["entrepreneurship", "Entrepreneurship"],
  ["mental_health", "Mental health & wellbeing"],
  ["media_literacy", "Media literacy & fake news"],
  ["arts_culture", "Arts & culture"],
  ["sport", "Sport & healthy lifestyle"],
  ["rural", "Rural development"],
  ["migration", "Migration & refugees"],
  ["disability", "Disability & accessibility"],
  ["lgbtqi", "LGBTQI+ inclusion"],
  ["employability", "Employability & skills"],
  ["european_awareness", "European awareness"],
  ["peace", "Peace & conflict transformation"],
  ["sustainability", "Sustainability & SDGs"],
  ["youth_work", "Quality youth work"],
  ["outdoor", "Outdoor education"],
  ["food", "Food & heritage"],
];

export const TARGET_GROUPS: Pair[] = [
  ["young_people", "Young people (13–30)"],
  ["youth_workers", "Youth workers"],
  ["fewer_opportunities", "Young people with fewer opportunities"],
  ["neet", "NEET young people"],
  ["migrants", "Young migrants & refugees"],
  ["rural_youth", "Rural & remote youth"],
  ["disabilities", "Young people with disabilities"],
  ["youth_leaders", "Youth leaders"],
  ["students", "Students"],
  ["trainers", "Trainers & facilitators"],
];

/** Barriers faced by participants with fewer opportunities (Erasmus+ inclusion framework). Private data. */
export const BARRIERS: Pair[] = [
  ["disability", "Disabilities"],
  ["health", "Health problems"],
  ["education", "Barriers linked to education & training"],
  ["cultural", "Cultural differences"],
  ["social", "Social barriers"],
  ["economic", "Economic barriers"],
  ["discrimination", "Barriers linked to discrimination"],
  ["geographical", "Geographical barriers"],
];

/** 2018 Key Competences for Lifelong Learning, used by Youthpass. */
export const KEY_COMPETENCES: { key: string; label: string; icon: string }[] = [
  { key: "literacy", label: "Literacy", icon: "📖" },
  { key: "multilingual", label: "Multilingual", icon: "🗣️" },
  { key: "stem", label: "Maths, science, technology & engineering", icon: "🔬" },
  { key: "digital", label: "Digital", icon: "💻" },
  { key: "personal", label: "Personal, social & learning to learn", icon: "🌱" },
  { key: "citizenship", label: "Citizenship", icon: "🏛️" },
  { key: "entrepreneurship", label: "Entrepreneurship", icon: "🚀" },
  { key: "cultural", label: "Cultural awareness & expression", icon: "🎭" },
];

export const competence = (key: string) => KEY_COMPETENCES.find((c) => c.key === key);

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "Native"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const CEFR_LABEL: Record<CefrLevel, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  B2: "Upper intermediate",
  C1: "Advanced",
  C2: "Proficient",
  Native: "Native",
};

export const PARTICIPANT_ROLES: Pair[] = [
  ["participant", "Participant"],
  ["group_leader", "Group leader"],
  ["facilitator", "Facilitator"],
  ["trainer", "Trainer"],
  ["youth_worker", "Youth worker"],
  ["volunteer", "ESC volunteer"],
  ["mentor", "Mentor"],
  ["coordinator", "Project coordinator"],
];

export const roleLabel = (role: string) => PARTICIPANT_ROLES.find(([k]) => k === role)?.[1] ?? role;

export const OPEN_TO: Pair[] = [
  ["youth_exchange", "Youth exchanges"],
  ["training_course", "Training courses"],
  ["esc_volunteering", "ESC volunteering"],
  ["facilitation", "Facilitating"],
  ["partnerships", "KA2 partnerships"],
  ["job_shadowing", "Job shadowing"],
];

export const DIETARY: string[] = ["Vegetarian", "Vegan", "Halal", "Kosher", "Gluten-free", "Lactose-free", "Nut allergy"];

export interface DistanceBand {
  min: number;
  max: number;
  label: string;
  standard: number;
  green: number | null;
}

/** Indicative travel unit costs per participant (youth, 2024+ calls). Always check the NA annex for the call year. */
export const DISTANCE_BANDS: DistanceBand[] = [
  { min: 10, max: 99, label: "10–99 km", standard: 28, green: 56 },
  { min: 100, max: 499, label: "100–499 km", standard: 211, green: 285 },
  { min: 500, max: 1999, label: "500–1,999 km", standard: 309, green: 417 },
  { min: 2000, max: 2999, label: "2,000–2,999 km", standard: 395, green: 535 },
  { min: 3000, max: 3999, label: "3,000–3,999 km", standard: 580, green: 785 },
  { min: 4000, max: 7999, label: "4,000–7,999 km", standard: 1188, green: null },
  { min: 8000, max: Infinity, label: "8,000 km +", standard: 1735, green: null },
];

export const distanceBand = (km: number) =>
  DISTANCE_BANDS.find((b) => km >= b.min && km <= b.max) ?? DISTANCE_BANDS[0];

export const travelGrant = (km: number, green: boolean) => {
  const b = distanceBand(km);
  return green && b.green ? b.green : b.standard;
};

/** Per-participant organisational support in youth exchanges, and inclusion support for participants with fewer opportunities. */
export const ORGANISATIONAL_SUPPORT_EUR = 125;
export const INCLUSION_SUPPORT_EUR = 125;

export const LANGUAGES: Pair[] = [
  ["en", "English"], ["fr", "French"], ["de", "German"], ["es", "Spanish"], ["it", "Italian"],
  ["pt", "Portuguese"], ["pl", "Polish"], ["ro", "Romanian"], ["nl", "Dutch"], ["el", "Greek"],
  ["hu", "Hungarian"], ["cs", "Czech"], ["sv", "Swedish"], ["fi", "Finnish"], ["et", "Estonian"],
  ["lv", "Latvian"], ["lt", "Lithuanian"], ["hr", "Croatian"], ["sl", "Slovenian"], ["bg", "Bulgarian"],
  ["tr", "Turkish"], ["mk", "Macedonian"], ["da", "Danish"], ["ga", "Irish"], ["mt", "Maltese"],
  ["uk", "Ukrainian"], ["ar", "Arabic"], ["ru", "Russian"], ["ca", "Catalan"],
];

export const languageLabel = (code: string) => LANGUAGES.find(([k]) => k === code)?.[1] ?? code;
export const label = (pairs: Pair[], key: string) => pairs.find(([k]) => k === key)?.[1] ?? key;
