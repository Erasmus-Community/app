import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { KEY_ACTIONS, PROJECT_TYPES, projectTypeLabel } from "../organization/constants";
import { Checkbox, Select, TextField } from "../../shared/ui";
import { UPCOMING_PROJECTS } from "./mockData";
import type { UpcomingProject } from "./types";
import {
  daysUntil,
  flag,
  formatDate,
  initials,
  originCountries,
  relativeDays,
  spotsLeft,
} from "./utils";

// Frontend-only concept for participants: upcoming projects, urgent calls first.
// Backed by mockData.ts — swap for GET /api/v1/opportunities once the shape settles.

const WHEN_OPTIONS: [string, string][] = [
  ["30", "Next 30 days"],
  ["90", "Next 3 months"],
  ["later", "Later than 3 months"],
];

const SORT_OPTIONS: [string, string][] = [
  ["urgent", "Most urgent first"],
  ["soonest", "Starting soonest"],
  ["spots", "Most spots left"],
];

const isUrgent = (p: UpcomingProject) => !!p.urgent_until && spotsLeft(p) > 0;

// ── Small pieces ─────────────────────────────────────────────────

function DateBlock({ iso, urgent }: { iso: string; urgent: boolean }) {
  return (
    <div
      className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-lg py-2 ${
        urgent ? "bg-red-50 text-red-700" : "bg-blue-50 text-eu-blue"
      }`}
    >
      <span className="text-xs font-semibold uppercase">{formatDate(iso, { month: "short" })}</span>
      <span className="text-2xl leading-none font-bold">{formatDate(iso, { day: "numeric" })}</span>
      <span className="text-[10px] opacity-75">{formatDate(iso, { weekday: "short" })}</span>
    </div>
  );
}

function SpotsBar({ project }: { project: UpcomingProject }) {
  const taken = project.travellers.length;
  const pct = Math.min(100, Math.round((taken / project.spots) * 100));
  const left = spotsLeft(project);
  return (
    <div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full ${isUrgent(project) ? "bg-red-500" : "bg-eu-blue"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 mb-0 text-xs text-gray-500">
        {taken}/{project.spots} places filled ·{" "}
        <strong className={left > 0 ? "text-gray-800" : "text-gray-400"}>
          {left > 0 ? `${left} left` : "full"}
        </strong>
      </p>
    </div>
  );
}

function TravellerStack({ project }: { project: UpcomingProject }) {
  const shown = project.travellers.slice(0, 5);
  const countries = originCountries(project);
  return (
    <div className="flex items-center gap-2">
      <div className="flex -space-x-2">
        {shown.map((t) => (
          <span
            key={t.id}
            title={`${t.name} · ${t.home_city}`}
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-eu-blue text-[10px] font-semibold text-white"
          >
            {initials(t.name)}
          </span>
        ))}
      </div>
      <span className="text-xs text-gray-500">
        {project.travellers.length} travelling from {countries.length} countries{" "}
        <span className="tracking-tighter">{countries.slice(0, 6).map(flag).join("")}</span>
      </span>
    </div>
  );
}

// ── Urgent strip ─────────────────────────────────────────────────

function UrgentCard({ project }: { project: UpcomingProject }) {
  const deadline = daysUntil(project.urgent_until!);
  return (
    <div className="flex w-72 shrink-0 flex-col rounded-lg border border-red-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="badge urgent">Urgent</span>
        <span className="text-xs font-semibold text-red-700">closes {relativeDays(deadline)}</span>
      </div>
      <strong className="mb-1 line-clamp-2 text-sm">{project.title}</strong>
      <p className="muted my-0 text-xs">
        {flag(project.venue_country)} {project.venue_city} · starts {formatDate(project.starts_on)}
      </p>
      <p className="my-2 text-2xl font-bold text-red-600">
        {spotsLeft(project)}
        <span className="ml-1 text-sm font-medium text-gray-600">participants needed</span>
      </p>
      {project.needed_from && (
        <p className="muted my-0 text-xs">
          Especially from{" "}
          {project.needed_from.map((c) => `${flag(c)} ${countryName(c)}`).join(", ")}
        </p>
      )}
      <div className="mt-auto flex gap-2 pt-3">
        <button className="btn danger flex-1 px-3 py-1.5 text-xs">I can go</button>
        <Link to={`/app/upcoming/${project.id}/flights`} className="btn secondary px-3 py-1.5 text-xs">
          ✈ Map
        </Link>
      </div>
    </div>
  );
}

// ── Project card ─────────────────────────────────────────────────

function ProjectCard({
  project,
  interested,
  onToggleInterest,
}: {
  project: UpcomingProject;
  interested: boolean;
  onToggleInterest: () => void;
}) {
  const urgent = isUrgent(project);
  const starts = daysUntil(project.starts_on);
  const nights = daysUntil(project.ends_on) - starts;

  return (
    <div className={`card flex gap-4 ${urgent ? "border-l-4 border-l-red-500" : ""}`}>
      <DateBlock iso={project.starts_on} urgent={urgent} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1">
              <strong className="text-base">{project.title}</strong>
              {urgent && <span className="badge urgent">Urgent · {spotsLeft(project)} needed</span>}
            </div>
            <p className="muted my-1 text-xs">
              <Link to={`/app/explore/organizations/${project.host_id}`} className="text-eu-blue hover:underline">
                {project.host_organization}
              </Link>{" "}
              · {flag(project.venue_country)} {project.venue_city},{" "}
              {countryName(project.venue_country)} · {formatDate(project.starts_on)} →{" "}
              {formatDate(project.ends_on)} ({nights} nights) ·{" "}
              <span className="font-medium text-gray-700">starts {relativeDays(starts)}</span>
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link to={`/app/upcoming/${project.id}/flights`} className="btn secondary px-3 py-1 text-xs">
              ✈ Who's flying in
            </Link>
            <button
              onClick={onToggleInterest}
              className={`btn px-3 py-1 text-xs ${interested ? "secondary" : ""}`}
              disabled={spotsLeft(project) === 0}
            >
              {interested ? "★ Interested" : "Apply"}
            </button>
          </div>
        </div>

        <div className="my-2 flex flex-wrap gap-1">
          <span className="badge">{project.key_action}</span>
          <span className="badge">{projectTypeLabel(project.project_type)}</span>
          {project.languages.map((l) => (
            <span key={l} className="badge bg-blue-50 text-eu-blue">{l}</span>
          ))}
        </div>

        <p className="my-2 text-sm text-gray-700">{project.description}</p>

        {urgent && project.needed_from && (
          <p className="my-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
            ⏰ Places must be filled by <strong>{formatDate(project.urgent_until!)}</strong>. Still looking for
            participants from {project.needed_from.map((c) => `${flag(c)} ${countryName(c)}`).join(", ")}.
          </p>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:items-center">
          <TravellerStack project={project} />
          <SpotsBar project={project} />
        </div>
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────

export default function UpcomingProjects() {
  const [q, setQ] = useState("");
  const [venueCountry, setVenueCountry] = useState("");
  const [projectType, setProjectType] = useState("");
  const [keyAction, setKeyAction] = useState("");
  const [when, setWhen] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [withSpots, setWithSpots] = useState(true);
  const [sort, setSort] = useState("urgent");
  const [interested, setInterested] = useState<Set<number>>(new Set());

  const venueCountries = useMemo(
    () =>
      Array.from(new Set(UPCOMING_PROJECTS.map((p) => p.venue_country)))
        .sort()
        .map((c) => [c, `${flag(c)} ${countryName(c)}`] as [string, string]),
    [],
  );

  const projects = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = UPCOMING_PROJECTS.filter((p) => {
      const d = daysUntil(p.starts_on);
      if (d < 0) return false;
      if (needle && !`${p.title} ${p.venue_city} ${p.host_organization}`.toLowerCase().includes(needle)) return false;
      if (venueCountry && p.venue_country !== venueCountry) return false;
      if (projectType && p.project_type !== projectType) return false;
      if (keyAction && p.key_action !== keyAction) return false;
      if (when === "30" && d > 30) return false;
      if (when === "90" && d > 90) return false;
      if (when === "later" && d <= 90) return false;
      if (urgentOnly && !isUrgent(p)) return false;
      if (withSpots && spotsLeft(p) === 0) return false;
      return true;
    });
    const bySoonest = (a: UpcomingProject, b: UpcomingProject) => a.starts_on.localeCompare(b.starts_on);
    if (sort === "soonest") return list.sort(bySoonest);
    if (sort === "spots") return list.sort((a, b) => spotsLeft(b) - spotsLeft(a));
    return list.sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)) || bySoonest(a, b));
  }, [q, venueCountry, projectType, keyAction, when, urgentOnly, withSpots, sort]);

  const urgent = useMemo(
    () =>
      UPCOMING_PROJECTS.filter(isUrgent).sort((a, b) => a.urgent_until!.localeCompare(b.urgent_until!)),
    [],
  );

  const totalSeats = UPCOMING_PROJECTS.reduce((n, p) => n + spotsLeft(p), 0);

  // Group by month when sorted chronologically
  const groups = useMemo(() => {
    if (sort !== "soonest") return [{ label: null as string | null, items: projects }];
    const map = new Map<string, UpcomingProject[]>();
    for (const p of projects) {
      const key = formatDate(p.starts_on, { month: "long", year: "numeric" });
      map.set(key, [...(map.get(key) ?? []), p]);
    }
    return Array.from(map, ([label, items]) => ({ label, items }));
  }, [projects, sort]);

  const toggleInterest = (id: number) =>
    setInterested((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="container wide">
      <div className="mb-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-0">Upcoming projects</h1>
          <p className="muted mt-1">Find your next Erasmus+ mobility. Urgent calls need people now.</p>
        </div>
        <div className="flex gap-2 text-center">
          <Stat value={UPCOMING_PROJECTS.length} label="upcoming" />
          <Stat value={urgent.length} label="urgent" tone="red" />
          <Stat value={totalSeats} label="open places" />
        </div>
      </div>

      {urgent.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 text-base">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
            </span>
            Participants needed urgently
          </h2>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {urgent.map((p) => (
              <UrgentCard key={p.id} project={p} />
            ))}
          </div>
        </section>
      )}

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField
          label="Search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Title, city, organization…"
          className="flex min-w-48 flex-1 flex-col"
        />
        <Select className="flex flex-col" label="Venue" value={venueCountry} onChange={(e) => setVenueCountry(e.target.value)} options={venueCountries} placeholder="Anywhere" />
        <Select className="flex flex-col" label="When" value={when} onChange={(e) => setWhen(e.target.value)} options={WHEN_OPTIONS} placeholder="Any time" />
        <Select className="flex flex-col" label="Type" value={projectType} onChange={(e) => setProjectType(e.target.value)} options={PROJECT_TYPES} placeholder="All types" />
        <Select
          className="flex flex-col"
          label="Key action"
          value={keyAction}
          onChange={(e) => setKeyAction(e.target.value)}
          options={KEY_ACTIONS.map((k) => [k, k] as [string, string])}
          placeholder="All"
        />
        <Select className="flex flex-col" label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} options={SORT_OPTIONS} placeholder="" />
        <div className="flex flex-col gap-1 pb-1">
          <Checkbox label="Urgent only" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} />
          <Checkbox label="Has places left" checked={withSpots} onChange={(e) => setWithSpots(e.target.checked)} />
        </div>
      </div>

      <p className="muted mb-2">
        {projects.length} project{projects.length !== 1 ? "s" : ""}
      </p>

      {projects.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No upcoming projects match your filters.</p>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.label ?? "all"}>
            {g.label && (
              <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">{g.label}</h3>
            )}
            {g.items.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                interested={interested.has(p.id)}
                onToggleInterest={() => toggleInterest(p.id)}
              />
            ))}
          </section>
        ))
      )}
    </div>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone?: "red" }) {
  return (
    <div className={`rounded-lg border px-3 py-1.5 ${tone === "red" ? "border-red-200 bg-red-50" : "border-gray-200 bg-white"}`}>
      <div className={`text-lg leading-tight font-bold ${tone === "red" ? "text-red-600" : "text-eu-blue"}`}>{value}</div>
      <div className="text-[11px] text-gray-500">{label}</div>
    </div>
  );
}
