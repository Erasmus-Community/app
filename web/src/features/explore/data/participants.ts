// Fictional participant profiles. Every traveller in the upcoming-projects mock gets a full,
// deterministic profile (same id → same profile on every load).

import { UPCOMING_PROJECTS } from "../../upcoming/mockData";
import type { Traveller, UpcomingProject } from "../../upcoming/types";
import { distanceKm } from "../../upcoming/utils";
import { ORGANIZATIONS, ORG_BY_CITY } from "./organizations";
import { PAST_PROJECTS, type PastProject } from "./pastProjects";
import { BARRIERS, DIETARY, KEY_COMPETENCES, THEMES, travelGrant, type CefrLevel } from "./reference";

export interface LanguageSkill {
  code: string;
  level: CefrLevel;
}

export interface Mobility {
  project: PastProject;
  role: string;
  km: number;
  green: boolean;
  grant: number;
  youthpass: boolean;
  /** Competences recorded on the Youthpass for this mobility */
  competences: string[];
  reflection?: string;
}

export interface UpcomingTrip {
  project: UpcomingProject;
  status: Traveller["status"];
  km: number;
  green: boolean;
  grant: number;
}

export interface Endorsement {
  org_id: number;
  author: string;
  text: string;
  skill: string;
}

export interface MockParticipant {
  id: number;
  name: string;
  age: number;
  home_city: string;
  home_country: string;
  home: [number, number];
  organization_id?: number;
  organization_name: string;
  headline: string;
  primary_role: string;
  roles: string[];
  bio: string;
  languages: LanguageSkill[];
  interests: string[];
  open_to: string[];
  available_from: string;
  looking_for_opportunities: boolean;
  history: Mobility[];
  upcoming: UpcomingTrip[];
  endorsements: Endorsement[];
  badges: { key: string; label: string; icon: string; hint: string }[];
  discover_eu?: number;
  joined: string;
  last_active_days: number;
  verified_by_org: boolean;
  color: string;
  socials: { instagram?: string; linkedin?: string };
  /** Private — visible only to the participant and their sending organisation. */
  private: {
    email: string;
    phone: string;
    birth_date: string;
    dietary: string[];
    accessibility?: string;
    fewer_opportunities: string[];
    emergency_contact: string;
    id_document_valid_until: string;
    ehic: boolean;
  };
}

// ── Deterministic randomness ─────────────────────────────────────

function rng(seed: number) {
  let a = seed * 2654435761;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const sample = <T,>(r: () => number, xs: readonly T[], n: number) => {
  const copy = [...xs];
  const out: T[] = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(r() * copy.length), 1)[0]);
  return out;
};

// ── Static lookups ───────────────────────────────────────────────

const NATIVE: Record<string, string[]> = {
  PT: ["pt"], ES: ["es"], FR: ["fr"], IT: ["it"], DE: ["de"], PL: ["pl"], CZ: ["cs"], AT: ["de"],
  HU: ["hu"], RO: ["ro"], BG: ["bg"], GR: ["el"], HR: ["hr"], SI: ["sl"], EE: ["et"], LV: ["lv"],
  LT: ["lt"], FI: ["fi"], SE: ["sv"], DK: ["da"], IE: ["en"], NL: ["nl"], BE: ["nl", "fr"],
  TR: ["tr"], MK: ["mk"], MT: ["mt", "en"],
};

const EXTRA_LANGS = ["fr", "de", "es", "it", "pt", "ru", "uk", "ar", "pl", "sv", "nl", "ca"];
const LEVELS: CefrLevel[] = ["A2", "B1", "B1", "B2", "B2", "C1"];

const PALETTE = ["#1f4e9c", "#0e7490", "#7c3aed", "#15803d", "#b45309", "#be123c", "#4338ca", "#0891b2", "#c026d3", "#ea580c"];

const HEADLINES: Record<string, string[]> = {
  participant: ["Student & first-time Erasmus+ participant", "Volunteer and outdoor enthusiast", "Young climate activist", "Aspiring social entrepreneur", "Community radio host"],
  group_leader: ["Group leader & youth worker", "Leading groups since my first exchange"],
  facilitator: ["Facilitator of non-formal learning", "Facilitator · energizer collector"],
  trainer: ["Trainer in human-rights education", "Freelance trainer for youth work"],
  youth_worker: ["Youth worker in a community centre", "Street youth worker"],
  volunteer: ["Former ESC volunteer", "ESC volunteer alumni"],
  mentor: ["ESC mentor and coach"],
  coordinator: ["Project coordinator for international youth work"],
};

const BIO_OPENERS_YOUNG = [
  "I joined my first youth exchange almost by accident and it changed how I see Europe.",
  "I study and volunteer in my local youth centre, mostly with teenagers from my neighbourhood.",
  "Outdoors, music and long conversations in shared kitchens — that's my happy place.",
  "After an ESC year abroad I came back with a new language and a lot of ideas.",
  "I'm the first in my family to travel abroad for a project, and I want more people from my town to do the same.",
];
const BIO_OPENERS_WORKER = [
  "I work with young people every day and love bringing new methods back home.",
  "I'm passionate about making international projects accessible to people who never travelled before.",
  "I design non-formal learning programmes and facilitate groups of all sizes.",
  "Ten years in youth work, the last five focused on international mobility and inclusion.",
  "I coordinate our organisation's Erasmus+ projects, from the application to the final report.",
];

const DIAL: Record<string, string> = {
  PT: "+351", ES: "+34", FR: "+33", IT: "+39", DE: "+49", PL: "+48", CZ: "+420", AT: "+43", HU: "+36",
  RO: "+40", BG: "+359", GR: "+30", HR: "+385", SI: "+386", EE: "+372", LV: "+371", LT: "+370",
  FI: "+358", SE: "+46", DK: "+45", IE: "+353", NL: "+31", BE: "+32", TR: "+90", MK: "+389", MT: "+356",
};

const BIO_CLOSERS = [
  "Always happy to run an energizer or translate at dinner.",
  "Looking for projects where I can bring my facilitation skills.",
  "Ask me about board games and vegan cooking!",
  "I'd love to co-organise a project in my hometown next year.",
  "Currently learning Spanish — corrections welcome.",
  "I travel by train whenever I can 🚆",
];

const REFLECTIONS = [
  "I learnt to speak in front of 30 people from 8 countries — something I couldn't imagine before.",
  "The intercultural night made me realise how much we share.",
  "I led a workshop for the first time and got really useful feedback.",
  "Managing the budget for our local follow-up project taught me a lot.",
  "I finally understood how EU decisions affect my town.",
  "Living with people from other cultures for a week made me more patient and curious.",
];

const ENDORSE_TEXT = [
  ["facilitation", "Ran our evening reflection groups with great sensitivity."],
  ["teamwork", "A natural team player who made sure nobody was left out."],
  ["leadership", "Took responsibility for the national group and kept everyone safe and informed."],
  ["languages", "Switched between three languages to help the group understand each other."],
  ["creativity", "Came up with the idea for our final exhibition and made it happen."],
  ["reliability", "Always on time, always prepared — a dream participant."],
] as const;

const ACCESSIBILITY = [
  "Step-free access needed (wheelchair user)",
  "Hearing impairment — prefers written instructions",
  "Needs quiet room for breaks",
  "Type 1 diabetes — fridge for insulin",
];

const pad = (n: number) => String(n).padStart(2, "0");

// ── Builder ──────────────────────────────────────────────────────

function build(t: Traveller): MockParticipant {
  const r = rng(t.id + 17);
  const org = t.organization_id ? ORGANIZATIONS.find((o) => o.id === t.organization_id) : ORG_BY_CITY[t.home_city];

  const roleRoll = r();
  const primary_role =
    roleRoll < 0.55 ? "participant" :
    roleRoll < 0.7 ? "group_leader" :
    roleRoll < 0.8 ? "youth_worker" :
    roleRoll < 0.88 ? "facilitator" :
    roleRoll < 0.93 ? "volunteer" :
    roleRoll < 0.97 ? "trainer" : "coordinator";
  const roles = Array.from(new Set([primary_role, ...(r() < 0.35 ? [pick(r, ["participant", "group_leader", "mentor", "facilitator"])] : [])]));

  const age = primary_role === "participant" || primary_role === "volunteer"
    ? 17 + Math.floor(r() * 12)
    : 23 + Math.floor(r() * 16);

  // Languages
  const native = NATIVE[t.home_country] ?? ["en"];
  const languages: LanguageSkill[] = native.map((code) => ({ code, level: "Native" as CefrLevel }));
  if (!native.includes("en")) languages.push({ code: "en", level: pick(r, LEVELS) });
  for (const code of sample(r, EXTRA_LANGS.filter((c) => !native.includes(c)), Math.floor(r() * 2.4))) {
    languages.push({ code, level: pick(r, ["A1", "A2", "B1", "B2"] as CefrLevel[]) });
  }

  const interests = sample(r, THEMES.map(([k]) => k), 3 + Math.floor(r() * 3));

  // History: projects where the sending org was a partner first, then anything else
  const related = PAST_PROJECTS.filter((p) => org && (p.partner_ids.includes(org.id) || p.host_id === org.id));
  const others = PAST_PROJECTS.filter((p) => !related.includes(p));
  const nHistory = primary_role === "participant" ? Math.floor(r() * 3) : 1 + Math.floor(r() * 5);
  const chosen = [...sample(r, related, Math.min(related.length, nHistory)), ...sample(r, others, Math.max(0, nHistory - related.length))]
    .sort((a, b) => b.starts_on.localeCompare(a.starts_on));

  const history: Mobility[] = chosen.map((project, i) => {
    const km = Math.round(distanceKm(t.home, project.venue));
    const green = r() < (km < 1500 ? 0.55 : 0.2);
    const role = i === chosen.length - 1 ? "participant" : pick(r, roles);
    const youthpass = r() < 0.85;
    return {
      project,
      role,
      km,
      green,
      grant: travelGrant(km, green),
      youthpass,
      competences: youthpass ? sample(r, Array.from(new Set([...project.competences, ...sample(r, KEY_COMPETENCES.map((c) => c.key), 2)])), 2 + Math.floor(r() * 3)) : [],
      reflection: youthpass && r() < 0.7 ? pick(r, REFLECTIONS) : undefined,
    };
  });

  const upcoming: UpcomingTrip[] = UPCOMING_PROJECTS.flatMap((p) =>
    p.travellers
      .filter((x) => x.id === t.id)
      .map((x) => {
        const km = Math.round(distanceKm(t.home, p.venue));
        const green = r() < (km < 1500 ? 0.5 : 0.15);
        return { project: p, status: x.status, km, green, grant: travelGrant(km, green) };
      }),
  );

  const endorseTexts = sample(r, ENDORSE_TEXT, ENDORSE_TEXT.length);
  const endorsers = Array.from(new Set(history.filter(() => r() < 0.5).map((m) => m.project.host_id))).slice(0, 3);
  const endorsements: Endorsement[] = endorsers.map((hostId, i) => {
    const host = ORGANIZATIONS.find((o) => o.id === hostId)!;
    const [skill, text] = endorseTexts[i];
    return { org_id: host.id, author: host.contacts[0]?.name ?? host.name, text, skill };
  });

  const countries = new Set(history.map((m) => m.project.venue_country));
  const greenTrips = history.filter((m) => m.green).length;
  const badges: MockParticipant["badges"] = [];
  if (history.length === 0) badges.push({ key: "first", label: "First mobility", icon: "🌟", hint: "Getting ready for their first Erasmus+ project" });
  if (countries.size >= 3) badges.push({ key: "explorer", label: `${countries.size} countries`, icon: "🧭", hint: "Took part in projects in 3+ countries" });
  if (greenTrips >= 2) badges.push({ key: "green", label: "Green traveller", icon: "🚆", hint: "Travelled green (train/bus/shared car) on 2+ trips" });
  if (roles.includes("facilitator") || roles.includes("trainer")) badges.push({ key: "facilitator", label: "Facilitator", icon: "🎤", hint: "Has facilitated sessions" });
  if (roles.includes("group_leader")) badges.push({ key: "leader", label: "Group leader", icon: "🧑‍🤝‍🧑", hint: "Has led a national group" });
  if (history.some((m) => m.project.action.startsWith("ESC"))) badges.push({ key: "esc", label: "Solidarity Corps", icon: "💛", hint: "European Solidarity Corps alumni" });
  if (languages.length >= 4) badges.push({ key: "polyglot", label: "Polyglot", icon: "🗣️", hint: "Speaks 4+ languages" });

  const birthYear = 2026 - age;
  const first = t.name.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const last = t.name.split(" ").slice(-1)[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const hasBarriers = r() < 0.28;

  return {
    id: t.id,
    name: t.name,
    age,
    home_city: t.home_city,
    home_country: t.home_country,
    home: t.home,
    organization_id: org?.id,
    organization_name: org?.name ?? t.organization,
    headline: pick(r, HEADLINES[primary_role]),
    primary_role,
    roles,
    bio: `${pick(r, primary_role === "participant" || primary_role === "volunteer" ? BIO_OPENERS_YOUNG : BIO_OPENERS_WORKER)} ${pick(r, BIO_CLOSERS)}`,
    languages,
    interests,
    open_to: sample(r, ["youth_exchange", "training_course", "esc_volunteering", "facilitation", "partnerships", "job_shadowing"], 1 + Math.floor(r() * 3)),
    available_from: `2027-${pad(1 + Math.floor(r() * 8))}-01`,
    looking_for_opportunities: r() < 0.7,
    history,
    upcoming,
    endorsements,
    badges,
    discover_eu: r() < 0.25 ? 2022 + Math.floor(r() * 4) : undefined,
    joined: `20${22 + Math.floor(r() * 4)}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 27))}`,
    last_active_days: Math.floor(r() * 40),
    verified_by_org: !!org && r() < 0.85,
    color: pick(r, PALETTE),
    socials: {
      instagram: r() < 0.6 ? `@${first}.${last}` : undefined,
      linkedin: primary_role !== "participant" && r() < 0.7 ? `${first}-${last}` : undefined,
    },
    private: {
      email: `${first}.${last}@mail.example`,
      phone: `${DIAL[t.home_country] ?? "+353"} ${Math.floor(100 + r() * 899)} ${Math.floor(100000 + r() * 899999)}`,
      birth_date: `${birthYear}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 27))}`,
      dietary: r() < 0.45 ? sample(r, DIETARY, 1 + Math.floor(r() * 2)) : [],
      accessibility: r() < 0.12 ? pick(r, ACCESSIBILITY) : undefined,
      fewer_opportunities: hasBarriers ? sample(r, BARRIERS.map(([k]) => k), 1 + Math.floor(r() * 2)) : [],
      emergency_contact: `${pick(r, ["Mother", "Father", "Partner", "Sibling", "Friend"])} · ${DIAL[t.home_country] ?? "+353"} ${Math.floor(100000000 + r() * 899999999)}`,
      id_document_valid_until: `20${27 + Math.floor(r() * 8)}-${pad(1 + Math.floor(r() * 12))}-01`,
      ehic: r() < 0.8,
    },
  };
}

const unique = new Map<number, Traveller>();
for (const p of UPCOMING_PROJECTS) for (const t of p.travellers) unique.set(t.id, t);

export const PARTICIPANTS: MockParticipant[] = Array.from(unique.values()).map(build);

export const findParticipant = (id: number) => PARTICIPANTS.find((p) => p.id === id);

export const participantsOfOrg = (orgId: number) => PARTICIPANTS.filter((p) => p.organization_id === orgId);

export const alumniHostedBy = (orgId: number) =>
  PARTICIPANTS.filter((p) => p.history.some((m) => m.project.host_id === orgId));

export function participantStats(p: MockParticipant) {
  const countries = new Set(p.history.map((m) => m.project.venue_country));
  const km = p.history.reduce((n, m) => n + m.km * 2, 0);
  const green = p.history.filter((m) => m.green).length;
  const youthpass = p.history.filter((m) => m.youthpass).length;
  const competences: Record<string, number> = {};
  for (const m of p.history) for (const c of m.competences) competences[c] = (competences[c] ?? 0) + 1;
  const days = p.history.reduce(
    (n, m) => n + Math.round((new Date(m.project.ends_on).getTime() - new Date(m.project.starts_on).getTime()) / 86_400_000) + 1,
    0,
  );
  return { countries, km, green, youthpass, competences, days, mobilities: p.history.length };
}
