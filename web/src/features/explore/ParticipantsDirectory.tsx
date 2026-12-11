import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { Checkbox, Select, TextField } from "../../shared/ui";
import { flag, formatDate } from "../upcoming/utils";
import { Avatar, Chip, MockBanner } from "./components";
import { PARTICIPANTS, participantStats, type MockParticipant } from "./data/participants";
import {
  CEFR_LEVELS,
  KEY_COMPETENCES,
  LANGUAGES,
  OPEN_TO,
  PARTICIPANT_ROLES,
  THEMES,
  label,
  languageLabel,
  roleLabel,
  type CefrLevel,
} from "./data/reference";

const SORTS: [string, string][] = [
  ["experience", "Most experienced"],
  ["active", "Recently active"],
  ["upcoming", "Travelling soon"],
  ["name", "Name A–Z"],
];

const levelRank = (l: CefrLevel) => CEFR_LEVELS.indexOf(l);

function ParticipantCard({ p }: { p: MockParticipant }) {
  const s = participantStats(p);
  const next = p.upcoming[0];
  return (
    <Link to={`/app/explore/participants/${p.id}`} className="card mb-0 flex min-w-0 flex-col gap-2 text-inherit no-underline transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <div className="relative">
          <Avatar name={p.name} color={p.color} size={48} />
          {p.last_active_days < 3 && (
            <span title="Active recently" className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-green-500" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <strong className="truncate text-[15px] text-gray-900">{p.name}</strong>
            {p.verified_by_org && <span title="Verified by sending organisation" className="text-xs text-eu-blue">✔</span>}
          </div>
          <p className="m-0 truncate text-xs text-gray-600">{p.headline}</p>
          <p className="muted m-0 truncate text-xs">
            {flag(p.home_country)} {p.home_city} · {p.organization_name}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {p.roles.map((r) => (
          <Chip key={r} tone={r === "participant" ? "gray" : "purple"}>{roleLabel(r)}</Chip>
        ))}
        {p.looking_for_opportunities && <Chip tone="green">Open to opportunities</Chip>}
      </div>

      <div className="flex flex-wrap gap-1 text-[11px] text-gray-600">
        {p.languages.map((l) => (
          <span key={l.code} className="rounded border border-gray-200 px-1.5 py-0.5">
            {languageLabel(l.code)} <strong>{l.level === "Native" ? "N" : l.level}</strong>
          </span>
        ))}
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-gray-100 pt-2 text-xs text-gray-500">
        <span>
          <strong className="text-gray-800">{s.mobilities}</strong> mobilities · <strong className="text-gray-800">{s.countries.size}</strong> countries
        </span>
        <span className="flex gap-0.5" title={p.badges.map((b) => b.label).join(", ")}>
          {p.badges.slice(0, 4).map((b) => (
            <span key={b.key}>{b.icon}</span>
          ))}
        </span>
      </div>
      {next && (
        <Chip tone="blue" className="self-start">
          ✈ {next.project.venue_city} · {formatDate(next.project.starts_on)}
        </Chip>
      )}
    </Link>
  );
}

export default function ParticipantsDirectory() {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [minLevel, setMinLevel] = useState<CefrLevel | "">("");
  const [role, setRole] = useState("");
  const [interest, setInterest] = useState("");
  const [competence, setCompetence] = useState("");
  const [openTo, setOpenTo] = useState("");
  const [travelling, setTravelling] = useState(false);
  const [lookingOnly, setLookingOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState("experience");
  const [limit, setLimit] = useState(24);

  const countries = useMemo(
    () =>
      Array.from(new Set(PARTICIPANTS.map((p) => p.home_country)))
        .sort()
        .map((c) => [c, `${flag(c)} ${countryName(c)}`] as [string, string]),
    [],
  );

  const languagesInUse = useMemo(() => {
    const used = new Set(PARTICIPANTS.flatMap((p) => p.languages.map((l) => l.code)));
    return LANGUAGES.filter(([k]) => used.has(k));
  }, []);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = PARTICIPANTS.filter((p) => {
      if (needle && !`${p.name} ${p.home_city} ${p.organization_name} ${p.headline}`.toLowerCase().includes(needle)) return false;
      if (country && p.home_country !== country) return false;
      if (language) {
        const skill = p.languages.find((l) => l.code === language);
        if (!skill) return false;
        if (minLevel && levelRank(skill.level) < levelRank(minLevel)) return false;
      }
      if (role && !p.roles.includes(role)) return false;
      if (interest && !p.interests.includes(interest)) return false;
      if (competence && !p.history.some((m) => m.competences.includes(competence))) return false;
      if (openTo && !p.open_to.includes(openTo)) return false;
      if (travelling && p.upcoming.length === 0) return false;
      if (lookingOnly && !p.looking_for_opportunities) return false;
      if (verifiedOnly && !p.verified_by_org) return false;
      return true;
    });
    return out.sort((a, b) =>
      sort === "active" ? a.last_active_days - b.last_active_days :
      sort === "name" ? a.name.localeCompare(b.name) :
      sort === "upcoming" ? (a.upcoming[0]?.project.starts_on ?? "9").localeCompare(b.upcoming[0]?.project.starts_on ?? "9") :
      b.history.length - a.history.length || b.languages.length - a.languages.length,
    );
  }, [q, country, language, minLevel, role, interest, competence, openTo, travelling, lookingOnly, verifiedOnly, sort]);

  const totals = useMemo(() => {
    const countriesSet = new Set(PARTICIPANTS.map((p) => p.home_country));
    const mobilities = PARTICIPANTS.reduce((n, p) => n + p.history.length, 0);
    const langs = new Set(PARTICIPANTS.flatMap((p) => p.languages.map((l) => l.code)));
    return { people: PARTICIPANTS.length, countries: countriesSet.size, mobilities, langs: langs.size };
  }, []);

  const sel = (lbl: string, value: string, set: (v: string) => void, options: [string, string][], placeholder: string) => (
    <Select className="flex flex-col" label={lbl} value={value} onChange={(e) => set(e.target.value)} options={options} placeholder={placeholder} />
  );

  return (
    <div className="container wide">
      <MockBanner />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-0">Participants</h1>
          <p className="muted mt-1">
            Young people, youth workers and facilitators. Find a group leader who speaks Polish, or facilitators with Youthpass experience in citizenship.
          </p>
        </div>
        <div className="flex gap-2 text-center text-xs text-gray-500">
          {[
            [totals.people, "people"],
            [totals.countries, "countries"],
            [totals.langs, "languages"],
            [totals.mobilities, "mobilities"],
          ].map(([v, l]) => (
            <div key={l as string} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5">
              <div className="text-lg leading-tight font-bold text-eu-blue">{v}</div>
              {l}
            </div>
          ))}
        </div>
      </div>

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, city, organisation…" className="flex min-w-48 flex-1 flex-col" />
        {sel("From", country, setCountry, countries, "Anywhere")}
        {sel("Speaks", language, setLanguage, languagesInUse, "Any language")}
        {language && sel("Min. level", minLevel, (v) => setMinLevel(v as CefrLevel | ""), CEFR_LEVELS.map((l) => [l, l]), "Any")}
        {sel("Role", role, setRole, PARTICIPANT_ROLES, "Any role")}
        {sel("Interested in", interest, setInterest, THEMES, "Any theme")}
        {sel("Youthpass competence", competence, setCompetence, KEY_COMPETENCES.map((c) => [c.key, `${c.icon} ${c.label}`]), "Any")}
        {sel("Open to", openTo, setOpenTo, OPEN_TO, "Anything")}
        {sel("Sort", sort, setSort, SORTS, "")}
        <div className="flex flex-col gap-1 pb-1">
          <Checkbox label="Travelling soon" checked={travelling} onChange={(e) => setTravelling(e.target.checked)} />
          <Checkbox label="Open to opportunities" checked={lookingOnly} onChange={(e) => setLookingOnly(e.target.checked)} />
          <Checkbox label="Verified by organisation" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
        </div>
      </div>

      <p className="muted mb-2">
        {list.length} participant{list.length !== 1 ? "s" : ""}
        {interest && <> interested in <strong>{label(THEMES, interest)}</strong></>}
      </p>

      {list.length === 0 ? (
        <div className="card text-center text-gray-400"><p className="my-6">No participants match your filters.</p></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.slice(0, limit).map((p) => (
              <ParticipantCard key={p.id} p={p} />
            ))}
          </div>
          {list.length > limit && (
            <div className="mt-4 text-center">
              <button className="btn secondary" onClick={() => setLimit((l) => l + 24)}>
                Show more ({list.length - limit} left)
              </button>
            </div>
          )}
        </>
      )}
      <p className="muted mt-6 text-xs">
        Privacy: age, contact details, dietary/accessibility needs and fewer-opportunities information are never shown in the directory.
      </p>
    </div>
  );
}
