import React from "react";
import { Link } from "react-router-dom";
import { UPCOMING_PROJECTS } from "../upcoming/mockData";
import { flag } from "../upcoming/utils";
import { Avatar, Chip, OrgLogo, Section } from "./components";
import { ORGANIZATIONS } from "./data/organizations";
import { PARTICIPANTS } from "./data/participants";
import { PAST_PROJECTS } from "./data/pastProjects";
import {
  ACCREDITATIONS,
  ACTIONS,
  BARRIERS,
  CEFR_LABEL,
  CEFR_LEVELS,
  DISTANCE_BANDS,
  INCLUSION_SUPPORT_EUR,
  KEY_COMPETENCES,
  ORGANISATIONAL_SUPPORT_EUR,
  ORG_TYPES,
  PARTICIPANT_ROLES,
  PRIORITIES,
  PRIORITY_ICON,
  TARGET_GROUPS,
  THEMES,
} from "./data/reference";

const SOURCES: [string, string][] = [
  ["Erasmus+ Programme Guide — registration (OID / PIC)", "https://erasmus-plus.ec.europa.eu/programme-guide/part-c/how-to-apply/step-1-registration"],
  ["Erasmus accreditation in youth (KA150)", "https://erasmus-plus.ec.europa.eu/programme-guide/part-b/key-action-1/erasmus-accreditation-youth"],
  ["European Solidarity Corps — Quality Label", "https://youth.europa.eu/solidarity/organisations/quality-label_en"],
  ["Youthpass — Key Competences framework", "https://www.youthpass.eu/en/help/faqs/keycompetences"],
  ["Erasmus+ inclusion — barriers and solutions", "https://erasmus-plus.ec.europa.eu/inclusion/barriers-and-solutions"],
  ["Erasmus+ inclusion — support for organisations", "https://erasmus-plus.ec.europa.eu/inclusion/support-for-organisations"],
  ["SALTO Otlas partner-finding tool", "https://www.salto-youth.net/tools/otlas-partner-finding/"],
  ["KA152-YOU applicable rates (example NA annex)", "https://www.erasmusplus.nl/sites/default/files/2024-09/KA152%20Annex%203%20Applicable%20Rates%202024%20%281%29.pdf"],
];

function ScreenCard({
  to,
  icon,
  title,
  description,
  children,
}: {
  to: string;
  icon: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <Link to={to} className="card mb-0 flex flex-col gap-2 text-inherit no-underline transition-shadow hover:shadow-md">
      <div className="flex items-center gap-2">
        <span className="text-2xl">{icon}</span>
        <strong className="text-base text-gray-900">{title}</strong>
        <span className="ml-auto text-eu-blue">→</span>
      </div>
      <p className="m-0 text-sm text-gray-600">{description}</p>
      {children}
    </Link>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="mt-0 mb-1 text-xs font-semibold text-gray-500">{title}</p>
      <div className="flex flex-wrap gap-1">
        {items.map((i) => (
          <Chip key={i}>{i}</Chip>
        ))}
      </div>
    </div>
  );
}

export default function ExploreHub() {
  const urgent = UPCOMING_PROJECTS.filter((p) => p.urgent_until);
  return (
    <div className="container wide">
      <div className="mb-6 rounded-xl bg-gradient-to-br from-eu-blue to-indigo-700 p-6 text-white">
        <Chip tone="yellow" className="mb-2">Concept screens · mock data only</Chip>
        <h1 className="m-0 text-3xl text-white">Explore the Erasmus+ network</h1>
        <p className="mt-2 mb-0 max-w-2xl text-white/85">
          Clickable prototypes for organisation and participant profiles, upcoming projects and flight maps. All
          people and organisations are fictional; field names and values follow real Erasmus+ / European Solidarity
          Corps documentation (sources at the bottom).
        </p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <span><strong className="text-xl">{ORGANIZATIONS.length}</strong> organisations</span>
          <span><strong className="text-xl">{PARTICIPANTS.length}</strong> participants</span>
          <span><strong className="text-xl">{UPCOMING_PROJECTS.length}</strong> upcoming projects</span>
          <span><strong className="text-xl">{PAST_PROJECTS.length}</strong> completed projects</span>
        </div>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <ScreenCard to="/app/explore/organizations" icon="🏢" title="Organisations" description="Partner-finding directory with Otlas-style filters, grid and network map.">
          <div className="flex -space-x-2">
            {ORGANIZATIONS.slice(0, 8).map((o) => (
              <span key={o.id} className="rounded-xl ring-2 ring-white"><OrgLogo org={o} size={32} /></span>
            ))}
          </div>
        </ScreenCard>
        <ScreenCard to="/app/explore/participants" icon="🧑‍🤝‍🧑" title="Participants" description="Profiles with languages (CEFR), Youthpass competences, mobility history and privacy levels.">
          <div className="flex -space-x-2">
            {PARTICIPANTS.slice(0, 10).map((p) => (
              <Avatar key={p.id} name={p.name} color={p.color} size={32} ring />
            ))}
          </div>
        </ScreenCard>
        <ScreenCard to="/app/upcoming" icon="📅" title="Upcoming projects" description="Filterable list of upcoming mobilities, urgent calls first.">
          <div className="flex flex-wrap gap-1">
            {urgent.map((p) => (
              <Chip key={p.id} tone="red">{flag(p.venue_country)} {p.venue_city}</Chip>
            ))}
          </div>
        </ScreenCard>
        <ScreenCard to={`/app/upcoming/${UPCOMING_PROJECTS[0].id}/flights`} icon="✈" title="Flights map" description="Animated map of participants flying to a venue, with a budget estimate from distance bands." />
      </div>

      <h2 className="mb-1">Example profiles</h2>
      <p className="muted mt-0 mb-3">A few good starting points.</p>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 12, 5, 16].map((id) => {
          const o = ORGANIZATIONS.find((x) => x.id === id)!;
          return (
            <Link key={id} to={`/app/explore/organizations/${id}`} className="card mb-0 flex min-w-0 items-center gap-2 text-inherit no-underline hover:shadow-md">
              <OrgLogo org={o} size={36} />
              <span className="min-w-0">
                <strong className="block truncate text-sm">{o.name}</strong>
                <span className="muted text-xs">{flag(o.country)} {o.city}</span>
              </span>
            </Link>
          );
        })}
        {[...PARTICIPANTS]
          .sort((a, b) => b.history.length - a.history.length)
          .slice(0, 4)
          .map((p) => (
            <Link key={p.id} to={`/app/explore/participants/${p.id}`} className="card mb-0 flex min-w-0 items-center gap-2 text-inherit no-underline hover:shadow-md">
              <Avatar name={p.name} color={p.color} size={36} />
              <span className="min-w-0">
                <strong className="block truncate text-sm">{p.name}</strong>
                <span className="muted block truncate text-xs">{flag(p.home_country)} {p.headline}</span>
              </span>
            </Link>
          ))}
      </div>

      <h2 className="mb-1">Programme reference</h2>
      <p className="muted mt-0 mb-3">
        The values these mocks use — candidates for real enum columns / lookup tables when the backend is built.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Organisation fields">
          <ul className="mt-0 pl-4 text-sm text-gray-700">
            <li><strong>OID</strong> (E + 8 digits) — Organisation ID for National-Agency (decentralised) actions</li>
            <li><strong>PIC</strong> (9 digits) — Participant Identification Code for centralised (EACEA) actions</li>
            <li>Legal name, legal status, non-profit / public body, region, city, website</li>
            <li>Accreditations, themes, target groups, experience per action, venue & accessibility</li>
          </ul>
          <List title="Organisation types" items={ORG_TYPES.map(([, l]) => l)} />
        </Section>

        <Section title="Accreditations & quality labels">
          <ul className="clean">
            {ACCREDITATIONS.map((a) => (
              <li key={a.key} className="border-b border-gray-100 py-1.5 text-sm last:border-0">
                <strong>{a.label}</strong>
                <p className="muted m-0 text-xs">{a.description}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Actions (youth field)">
          <ul className="clean">
            {ACTIONS.map((a) => (
              <li key={a.code} className="flex gap-3 py-0.5 text-sm">
                <span className="w-24 shrink-0 font-mono text-xs font-semibold">{a.code}</span>
                {a.label}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Priorities, themes & target groups">
          <div className="flex flex-col gap-3">
            <List title="Horizontal priorities" items={PRIORITIES.map(([k, l]) => `${PRIORITY_ICON[k]} ${l}`)} />
            <List title="Themes" items={THEMES.map(([, l]) => l)} />
            <List title="Target groups" items={TARGET_GROUPS.map(([, l]) => l)} />
          </div>
        </Section>

        <Section title="Participant fields">
          <div className="flex flex-col gap-3">
            <List title="Roles" items={PARTICIPANT_ROLES.map(([, l]) => l)} />
            <List title="Youthpass key competences (2018)" items={KEY_COMPETENCES.map((c) => `${c.icon} ${c.label}`)} />
            <List title="Languages — CEFR" items={CEFR_LEVELS.map((l) => `${l} ${CEFR_LABEL[l]}`)} />
          </div>
        </Section>

        <Section title="Inclusion (private data)">
          <p className="mt-0 text-sm text-gray-700">
            Barriers a participant with fewer opportunities may face. Visible only to the participant and their sending organisation;
            the organisation can claim inclusion support (≈ €{INCLUSION_SUPPORT_EUR} per participant).
          </p>
          <List title="Barriers" items={BARRIERS.map(([, l]) => l)} />
        </Section>

        <Section title="Travel distance bands (indicative, youth)" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="py-1 pr-4">One-way distance</th>
                  <th className="py-1 pr-4">Standard travel</th>
                  <th className="py-1 pr-4">Green travel</th>
                </tr>
              </thead>
              <tbody>
                {DISTANCE_BANDS.map((b) => (
                  <tr key={b.label} className="border-t border-gray-100">
                    <td className="py-1 pr-4">{b.label}</td>
                    <td className="py-1 pr-4">€{b.standard}</td>
                    <td className="py-1 pr-4">{b.green ? <span className="text-green-700">€{b.green}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted mt-2 mb-0 text-xs">
            Per participant, from the EU distance calculator band. Green rate applies when sustainable transport covers most of the round trip.
            Organisational support in youth exchanges ≈ €{ORGANISATIONAL_SUPPORT_EUR}/participant. Amounts change by call year — always check the
            National Agency's annex.
          </p>
        </Section>
      </div>

      <Section title="Sources" className="mt-4">
        <ul className="m-0 pl-4 text-sm">
          {SOURCES.map(([t, u]) => (
            <li key={u}>
              <a href={u} target="_blank" rel="noreferrer" className="text-eu-blue">{t}</a>
            </li>
          ))}
        </ul>
        <p className="muted mt-2 mb-0 text-xs">Researched November 2026. Names, OIDs, PICs, people and websites in the mocks are invented.</p>
      </Section>
    </div>
  );
}
