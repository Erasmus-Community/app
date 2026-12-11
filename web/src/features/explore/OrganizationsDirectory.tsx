import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { Checkbox, Select, TextField } from "../../shared/ui";
import { UPCOMING_PROJECTS } from "../upcoming/mockData";
import { flag } from "../upcoming/utils";
import ArcMap from "./ArcMap";
import { AccreditationBadges, Chip, MockBanner, OrgLogo, Stars } from "./components";
import { ORGANIZATIONS, averageRating, partnersOf, type MockOrganization } from "./data/organizations";
import { ACCREDITATIONS, ACTIONS, ORG_TYPES, PRIORITIES, PRIORITY_ICON, TARGET_GROUPS, THEMES, label } from "./data/reference";

const SORTS: [string, string][] = [
  ["active", "Most active"],
  ["rating", "Best rated"],
  ["newest", "Newest"],
  ["name", "Name A–Z"],
];

const hostsUpcoming = (org: MockOrganization) => UPCOMING_PROJECTS.some((p) => p.host_id === org.id);

function OrgCard({ org }: { org: MockOrganization }) {
  const rating = averageRating(org);
  const upcoming = UPCOMING_PROJECTS.filter((p) => p.host_id === org.id);
  return (
    <Link
      to={`/app/explore/organizations/${org.id}`}
      className="card mb-0 flex min-w-0 flex-col gap-2 text-inherit no-underline transition-shadow hover:shadow-md"
    >
      <div className="flex items-start gap-3">
        <OrgLogo org={org} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <strong className="truncate text-[15px] text-gray-900">{org.name}</strong>
            {org.verified && <span title="Verified OID" className="text-eu-blue">✔</span>}
          </div>
          <p className="muted m-0 text-xs">
            {flag(org.country)} {org.city}, {countryName(org.country)} · {label(ORG_TYPES, org.type)}
          </p>
        </div>
      </div>
      <p className="m-0 text-sm text-gray-700">{org.tagline}</p>
      <AccreditationBadges keys={org.accreditations} compact />
      <div className="flex flex-wrap gap-1">
        {org.priorities.map((p) => (
          <span key={p} title={label(PRIORITIES, p)}>{PRIORITY_ICON[p]}</span>
        ))}
        {org.themes.slice(0, 3).map((t) => (
          <Chip key={t}>{label(THEMES, t)}</Chip>
        ))}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
        <span>
          <strong className="text-gray-800">{org.stats.coordinated + org.stats.partnered}</strong> projects ·{" "}
          <strong className="text-gray-800">{(org.stats.sent + org.stats.hosted).toLocaleString()}</strong> participants
        </span>
        {rating ? (
          <span className="flex items-center gap-1">
            <Stars value={rating} size="text-xs" /> {rating.toFixed(1)}
          </span>
        ) : (
          <span>New</span>
        )}
      </div>
      {(upcoming.length > 0 || org.partner_call) && (
        <div className="flex flex-wrap gap-1">
          {upcoming.length > 0 && <Chip tone="red">📅 Hosting {upcoming.length} upcoming</Chip>}
          {org.partner_call && <Chip tone="yellow">🤝 Looking for partners</Chip>}
        </div>
      )}
    </Link>
  );
}

export default function OrganizationsDirectory() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [type, setType] = useState("");
  const [theme, setTheme] = useState("");
  const [target, setTarget] = useState("");
  const [accr, setAccr] = useState("");
  const [actionCode, setActionCode] = useState("");
  const [priority, setPriority] = useState("");
  const [lookingForPartners, setLookingForPartners] = useState(false);
  const [hosting, setHosting] = useState(false);
  const [sort, setSort] = useState("active");
  const [view, setView] = useState<"grid" | "map">("grid");
  const [hovered, setHovered] = useState<number | null>(null);

  const countries = useMemo(
    () =>
      Array.from(new Set(ORGANIZATIONS.map((o) => o.country)))
        .sort()
        .map((c) => [c, `${flag(c)} ${countryName(c)}`] as [string, string]),
    [],
  );

  const orgs = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = ORGANIZATIONS.filter((o) => {
      if (needle && !`${o.name} ${o.legal_name} ${o.city} ${o.tagline} ${o.oid}`.toLowerCase().includes(needle)) return false;
      if (country && o.country !== country) return false;
      if (type && o.type !== type) return false;
      if (theme && !o.themes.includes(theme)) return false;
      if (target && !o.target_groups.includes(target)) return false;
      if (accr && !o.accreditations.includes(accr)) return false;
      if (actionCode && !o.experience[actionCode]) return false;
      if (priority && !o.priorities.includes(priority)) return false;
      if (lookingForPartners && !o.partner_call) return false;
      if (hosting && !hostsUpcoming(o)) return false;
      return true;
    });
    const activity = (o: MockOrganization) => o.stats.coordinated + o.stats.partnered;
    return list.sort((a, b) =>
      sort === "rating" ? (averageRating(b) ?? 0) - (averageRating(a) ?? 0) :
      sort === "newest" ? b.founded - a.founded :
      sort === "name" ? a.name.localeCompare(b.name) :
      activity(b) - activity(a),
    );
  }, [q, country, type, theme, target, accr, actionCode, priority, lookingForPartners, hosting, sort]);

  const activeFilters = [country, type, theme, target, accr, actionCode, priority].filter(Boolean).length + Number(lookingForPartners) + Number(hosting);
  const reset = () => {
    setQ(""); setCountry(""); setType(""); setTheme(""); setTarget(""); setAccr(""); setActionCode(""); setPriority("");
    setLookingForPartners(false); setHosting(false);
  };

  // Network arcs for the map view (each partnership once)
  const arcs = useMemo(() => {
    const ids = new Set(orgs.map((o) => o.id));
    const seen = new Set<string>();
    const out = [];
    for (const o of orgs) {
      for (const p of partnersOf(o)) {
        if (!ids.has(p.id)) continue;
        const key = [o.id, p.id].sort().join("-");
        if (seen.has(key)) continue;
        seen.add(key);
        const lit = hovered === o.id || hovered === p.id;
        out.push({ id: key, from: o.coords, to: p.coords, color: lit ? "#ffd617" : "#1f4e9c", width: lit ? 3 : 1, dashed: false });
      }
    }
    return out;
  }, [orgs, hovered]);

  const sel = (lbl: string, value: string, set: (v: string) => void, options: [string, string][], placeholder: string) => (
    <Select className="flex flex-col" label={lbl} value={value} onChange={(e) => set(e.target.value)} options={options} placeholder={placeholder} />
  );

  return (
    <div className="container wide">
      <MockBanner />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-0">Organisations</h1>
          <p className="muted mt-1">
            Find partners for Erasmus+ and European Solidarity Corps projects — by theme, target group and accreditation.
          </p>
        </div>
        <div className="flex overflow-hidden rounded-md border border-gray-200 bg-white text-sm">
          {(["grid", "map"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`cursor-pointer border-0 px-3 py-1.5 ${view === v ? "bg-eu-blue text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}
            >
              {v === "grid" ? "▦ Grid" : "🗺 Map"}
            </button>
          ))}
        </div>
      </div>

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, city, OID…" className="flex min-w-48 flex-1 flex-col" />
        {sel("Country", country, setCountry, countries, "All")}
        {sel("Type", type, setType, ORG_TYPES, "All types")}
        {sel("Theme", theme, setTheme, THEMES, "All themes")}
        {sel("Target group", target, setTarget, TARGET_GROUPS, "Anyone")}
        {sel("Accreditation", accr, setAccr, ACCREDITATIONS.map((a) => [a.key, a.short] as [string, string]), "Any")}
        {sel("Experience in", actionCode, setActionCode, ACTIONS.map((a) => [a.code, `${a.code} · ${a.label}`] as [string, string]), "Any action")}
        {sel("Priority", priority, setPriority, PRIORITIES, "Any")}
        {sel("Sort", sort, setSort, SORTS, "")}
        <div className="flex flex-col gap-1 pb-1">
          <Checkbox label="Looking for partners" checked={lookingForPartners} onChange={(e) => setLookingForPartners(e.target.checked)} />
          <Checkbox label="Hosting soon" checked={hosting} onChange={(e) => setHosting(e.target.checked)} />
        </div>
      </div>

      <div className="mb-2 flex items-center gap-3">
        <p className="muted m-0">
          {orgs.length} organisation{orgs.length !== 1 ? "s" : ""}
        </p>
        {activeFilters > 0 && (
          <button onClick={reset} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-eu-blue underline">
            Clear {activeFilters} filter{activeFilters !== 1 ? "s" : ""}
          </button>
        )}
      </div>

      {orgs.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No organisations match your filters.</p>
        </div>
      ) : view === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orgs.map((o) => (
            <OrgCard key={o.id} org={o} />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
          <ArcMap
            key={orgs.map((o) => o.id).join(",")}
            height={560}
            arcs={arcs}
            points={orgs.map((o) => ({
              id: o.id,
              coord: o.coords,
              color: o.color,
              kind: "logo" as const,
              text: o.name.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join(""),
              label: `${o.name} · ${o.city}`,
              highlighted: hovered === o.id,
              onClick: () => navigate(`/app/explore/organizations/${o.id}`),
            }))}
          />
          <ul className="clean card mb-0 max-h-[560px] overflow-y-auto p-2">
            {orgs.map((o) => (
              <li key={o.id}>
                <Link
                  to={`/app/explore/organizations/${o.id}`}
                  onMouseEnter={() => setHovered(o.id)}
                  onMouseLeave={() => setHovered(null)}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-inherit no-underline ${hovered === o.id ? "bg-eu-yellow/30" : "hover:bg-gray-50"}`}
                >
                  <OrgLogo org={o} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-800">{o.name}</span>
                    <span className="block text-xs text-gray-500">
                      {flag(o.country)} {o.city} · {partnersOf(o).length} partners
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
