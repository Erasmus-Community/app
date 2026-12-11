import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { Select, TextArea } from "../../shared/ui";
import { projectTypeLabel } from "../organization/constants";
import { UPCOMING_PROJECTS } from "../upcoming/mockData";
import { daysUntil, flag, formatDate, relativeDays, spotsLeft } from "../upcoming/utils";
import ArcMap from "./ArcMap";
import {
  AccreditationBadges,
  Avatar,
  Chip,
  CopyField,
  EmptyState,
  MockBanner,
  OrgLogo,
  Section,
  StatTile,
  Stars,
  Tabs,
  Toast,
  useToast,
} from "./components";
import { averageRating, findOrganization, partnersOf, type MockOrganization } from "./data/organizations";
import { alumniHostedBy, participantsOfOrg, type MockParticipant } from "./data/participants";
import { PAST_PROJECTS } from "./data/pastProjects";
import {
  ACCREDITATIONS,
  ACTIONS,
  ORG_TYPES,
  PRIORITIES,
  PRIORITY_ICON,
  TARGET_GROUPS,
  THEMES,
  action,
  label,
  languageLabel,
} from "./data/reference";

type Tab = "overview" | "projects" | "network" | "people" | "reviews";
type Viewer = "visitor" | "partner" | "owner";

// ── Partnership request modal ────────────────────────────────────

function PartnershipModal({ org, onClose, onSent }: { org: MockOrganization; onClose: () => void; onSent: () => void }) {
  const [actionCode, setActionCode] = useState(org.partner_call?.action ?? "KA152-YOU");
  const [message, setMessage] = useState(
    `Hello ${org.contacts[0]?.name.split(" ")[0] ?? ""}, we are a youth organisation and would love to cooperate with ${org.name} on an upcoming project.`,
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-3">
          <OrgLogo org={org} size={36} />
          <div>
            <h3 className="m-0 text-base">Request partnership</h3>
            <p className="muted m-0 text-xs">{org.name} will see your organisation profile and message.</p>
          </div>
        </div>
        <Select
          className="mb-3 flex flex-col"
          label="For which kind of project?"
          value={actionCode}
          onChange={(e) => setActionCode(e.target.value)}
          options={ACTIONS.map((a) => [a.code, `${a.code} · ${a.label}`] as [string, string])}
          placeholder=""
        />
        <TextArea label="Message" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
        <p className="muted mt-2 mb-0 text-xs">
          Once accepted you will see each other's contact details and connection-only map pins.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={onSent}>Send request</button>
        </div>
      </div>
    </div>
  );
}

// ── Overview ─────────────────────────────────────────────────────

function Overview({ org }: { org: MockOrganization }) {
  const experience = Object.entries(org.experience).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...experience.map(([, n]) => n), 1);
  return (
    <>
      <Section title="About">
        <p className="mt-0 text-[15px] leading-relaxed text-gray-800">{org.about}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">Erasmus+ priorities</p>
            <div className="flex flex-wrap gap-1">
              {org.priorities.map((p) => (
                <Chip key={p} tone="blue">{PRIORITY_ICON[p]} {label(PRIORITIES, p)}</Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">Working languages</p>
            <div className="flex flex-wrap gap-1">
              {org.languages.map((l) => (
                <Chip key={l}>{languageLabel(l)}</Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">Focused on</p>
            <div className="flex flex-wrap gap-1">
              {org.themes.map((t) => (
                <Chip key={t}>{label(THEMES, t)}</Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">Works with</p>
            <div className="flex flex-wrap gap-1">
              {org.target_groups.map((t) => (
                <Chip key={t} tone="purple">{label(TARGET_GROUPS, t)}</Chip>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section title="Experience by action">
        <ul className="clean">
          {experience.map(([code, n]) => (
            <li key={code} className="flex items-center gap-3 py-1">
              <span className="w-24 shrink-0 font-mono text-xs font-semibold text-gray-700">{code}</span>
              <span className="hidden w-48 shrink-0 truncate text-sm text-gray-600 sm:block">{action(code)?.label}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                <span className="block h-full rounded-full bg-eu-blue" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span className="w-8 text-right text-sm font-semibold">{n}</span>
            </li>
          ))}
        </ul>
      </Section>

      {org.accreditations.length > 0 && (
        <Section title="Accreditations & quality labels">
          <ul className="clean grid gap-2 sm:grid-cols-2">
            {org.accreditations.map((k) => {
              const a = ACCREDITATIONS.find((x) => x.key === k)!;
              return (
                <li key={k} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="m-0 text-sm font-semibold">{a.tone === "green" ? "💛" : "🏅"} {a.label}</p>
                  <p className="muted m-0 mt-1 text-xs">{a.description}</p>
                  <p className="m-0 mt-1 text-[11px] text-gray-400">Valid until end of 2021–2027 programme</p>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section title="Venue & inclusion">
        <div className="grid gap-3 sm:grid-cols-4">
          <StatTile icon="🏠" value={org.facilities.venue_capacity ?? "—"} label="training capacity" />
          <StatTile icon="🛏" value={org.facilities.beds ?? "—"} label="beds on site" />
          <StatTile icon="♿" value={org.facilities.wheelchair_accessible ? "Yes" : "No"} label="step-free access" tone={org.facilities.wheelchair_accessible ? "green" : "amber"} />
          <StatTile icon="🍳" value={org.facilities.kitchen ? "Yes" : "No"} label="own kitchen" />
        </div>
        {org.facilities.notes && <p className="muted mb-0 text-sm">{org.facilities.notes}</p>}
      </Section>
    </>
  );
}

// ── Projects ─────────────────────────────────────────────────────

function Projects({ org }: { org: MockOrganization }) {
  const hosting = UPCOMING_PROJECTS.filter((p) => p.host_id === org.id);
  const sending = UPCOMING_PROJECTS.filter((p) => p.host_id !== org.id && p.travellers.some((t) => t.organization_id === org.id));
  const past = PAST_PROJECTS.filter((p) => p.host_id === org.id || p.partner_ids.includes(org.id)).sort((a, b) =>
    b.starts_on.localeCompare(a.starts_on),
  );

  return (
    <>
      <Section title={`Upcoming (${hosting.length + sending.length})`}>
        {hosting.length + sending.length === 0 && <EmptyState>No upcoming projects.</EmptyState>}
        <ul className="clean">
          {[...hosting.map((p) => ({ p, role: "Host" })), ...sending.map((p) => ({ p, role: "Sending partner" }))].map(({ p, role }) => {
            const sent = p.travellers.filter((t) => t.organization_id === org.id).length;
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-gray-100 py-3 last:border-0">
                <div className="flex w-14 flex-col items-center rounded-lg bg-blue-50 py-1 text-eu-blue">
                  <span className="text-[10px] font-semibold uppercase">{formatDate(p.starts_on, { month: "short" })}</span>
                  <span className="text-lg leading-none font-bold">{formatDate(p.starts_on, { day: "numeric" })}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <strong className="text-sm">{p.title}</strong>
                    <Chip tone={role === "Host" ? "blue" : "gray"}>{role}</Chip>
                    {p.urgent_until && spotsLeft(p) > 0 && <span className="badge urgent">{spotsLeft(p)} needed</span>}
                  </div>
                  <p className="muted m-0 text-xs">
                    {flag(p.venue_country)} {p.venue_city} · {p.key_action} · {projectTypeLabel(p.project_type)} · starts {relativeDays(daysUntil(p.starts_on))}
                    {role !== "Host" && ` · sending ${sent} participant${sent !== 1 ? "s" : ""}`}
                  </p>
                </div>
                <Link to={`/app/upcoming/${p.id}/flights`} className="btn secondary px-3 py-1 text-xs">✈ Flights</Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={`Track record (${past.length})`}>
        {past.length === 0 && <EmptyState>No completed projects listed yet.</EmptyState>}
        <ul className="clean grid gap-3 sm:grid-cols-2">
          {past.map((p) => {
            const host = findOrganization(p.host_id)!;
            return (
              <li key={p.id} className="rounded-lg border border-gray-100 p-3">
                <div className="flex items-start gap-2">
                  <span className="text-2xl">{p.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <strong className="text-sm">{p.title}</strong>
                    <p className="muted m-0 text-xs">
                      {p.action} · {flag(p.venue_country)} {p.venue_city} · {formatDate(p.starts_on, { month: "short", year: "numeric" })} · {p.participants} participants
                    </p>
                  </div>
                  <Chip tone={p.host_id === org.id ? "blue" : "gray"}>{p.host_id === org.id ? "Coordinator" : "Partner"}</Chip>
                </div>
                <p className="mt-2 mb-1 text-sm text-gray-700">{p.summary}</p>
                {p.outcome && <p className="m-0 text-xs text-green-700">✓ {p.outcome}</p>}
                {p.host_id !== org.id && (
                  <p className="m-0 mt-1 text-xs text-gray-500">
                    Hosted by <Link to={`/app/explore/organizations/${host.id}`} className="text-eu-blue">{host.name}</Link>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

// ── Network ──────────────────────────────────────────────────────

function Network({ org }: { org: MockOrganization }) {
  const partners = partnersOf(org);
  const shared = (p: MockOrganization) =>
    PAST_PROJECTS.filter(
      (x) => (x.host_id === org.id || x.partner_ids.includes(org.id)) && (x.host_id === p.id || x.partner_ids.includes(p.id)),
    ).length;
  const countries = new Set(partners.map((p) => p.country));

  return (
    <>
      <Section title={`Partner network · ${partners.length} organisations in ${countries.size} countries`}>
        <ArcMap
          height={360}
          arcs={partners.map((p) => ({ id: p.id, from: org.coords, to: p.coords, color: p.color, width: 1.5 + shared(p) * 0.7 }))}
          points={[
            { id: "self", coord: org.coords, color: org.color, kind: "star", label: org.name },
            ...partners.map((p) => ({ id: p.id, coord: p.coords, color: p.color, kind: "dot" as const, label: p.name })),
          ]}
        />
        <p className="muted mt-2 mb-0 text-xs">Line thickness = number of projects done together.</p>
      </Section>
      <div className="grid gap-3 sm:grid-cols-2">
        {partners.map((p) => (
          <Link key={p.id} to={`/app/explore/organizations/${p.id}`} className="card mb-0 flex items-center gap-3 text-inherit no-underline hover:shadow-md">
            <OrgLogo org={p} size={40} />
            <div className="min-w-0 flex-1">
              <strong className="block truncate text-sm">{p.name}</strong>
              <span className="muted text-xs">
                {flag(p.country)} {p.city} · {shared(p)} shared project{shared(p) !== 1 ? "s" : ""}
              </span>
            </div>
            <Chip tone="green">Partner</Chip>
          </Link>
        ))}
      </div>
    </>
  );
}

// ── People ───────────────────────────────────────────────────────

function PersonCard({ p, note }: { p: MockParticipant; note: string }) {
  return (
    <Link to={`/app/explore/participants/${p.id}`} className="flex items-center gap-2 rounded-lg border border-gray-100 p-2 text-inherit no-underline hover:bg-gray-50">
      <Avatar name={p.name} color={p.color} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-gray-800">{p.name}</span>
        <span className="block truncate text-xs text-gray-500">{flag(p.home_country)} {note}</span>
      </span>
    </Link>
  );
}

function People({ org, viewer }: { org: MockOrganization; viewer: Viewer }) {
  const members = participantsOfOrg(org.id);
  const alumni = alumniHostedBy(org.id).filter((p) => p.organization_id !== org.id);
  return (
    <>
      <Section title="Team">
        <ul className="clean grid gap-2 sm:grid-cols-2">
          {org.contacts.map((c) => (
            <li key={c.name} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
              <Avatar name={c.name} color={org.color} size={40} />
              <div className="min-w-0">
                <strong className="block text-sm">{c.name}</strong>
                <span className="muted block text-xs">{c.role} · speaks {c.languages.map(languageLabel).join(", ")}</span>
                {viewer === "visitor" ? (
                  <span className="text-xs text-gray-400">🔒 Contact visible to partners</span>
                ) : (
                  <span className="text-xs text-eu-blue">
                    {c.name.split(" ")[0].toLowerCase()}@{org.website}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={`Participants we send (${members.length})`}>
        {members.length === 0 && <EmptyState>No participant profiles linked yet.</EmptyState>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((p) => (
            <PersonCard key={p.id} p={p} note={`${p.home_city} · ${p.history.length} mobilities`} />
          ))}
        </div>
      </Section>
      <Section title={`Alumni we hosted (${alumni.length})`}>
        {alumni.length === 0 && <EmptyState>No alumni yet.</EmptyState>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {alumni.slice(0, 24).map((p) => (
            <PersonCard key={p.id} p={p} note={`${p.home_city} · ${p.organization_name}`} />
          ))}
        </div>
      </Section>
    </>
  );
}

// ── Reviews ──────────────────────────────────────────────────────

function Reviews({ org }: { org: MockOrganization }) {
  const avg = averageRating(org);
  const authors = alumniHostedBy(org.id);
  const projects = PAST_PROJECTS.filter((p) => p.host_id === org.id);
  if (!avg) return <Section title="Reviews"><EmptyState>No reviews yet.</EmptyState></Section>;
  const dist = [5, 4, 3, 2, 1].map((s) => org.reviews.filter((r) => r.rating === s).length);
  return (
    <Section title="Participant reviews">
      <div className="mb-4 flex flex-wrap items-center gap-6">
        <div className="text-center">
          <div className="text-4xl font-bold text-gray-900">{avg.toFixed(1)}</div>
          <Stars value={avg} size="text-lg" />
          <div className="muted text-xs">{org.reviews.length} reviews</div>
        </div>
        <div className="min-w-48 flex-1">
          {dist.map((n, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-3 text-gray-500">{5 - i}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                <span className="block h-full bg-amber-400" style={{ width: `${(n / org.reviews.length) * 100}%` }} />
              </span>
              <span className="w-4 text-right text-gray-500">{n}</span>
            </div>
          ))}
        </div>
      </div>
      <ul className="clean">
        {org.reviews.map((r, i) => {
          const a = authors[i];
          const proj = projects[i % Math.max(1, projects.length)];
          return (
            <li key={i} className="border-t border-gray-100 py-3">
              <div className="mb-1 flex items-center gap-2">
                {a ? <Avatar name={a.name} color={a.color} size={28} /> : <Avatar name="Anonymous" color="#9ca3af" size={28} />}
                <span className="text-sm font-medium">
                  {a ? <Link to={`/app/explore/participants/${a.id}`} className="text-gray-800">{a.name}</Link> : "Anonymous participant"}
                </span>
                {a && <span className="muted text-xs">{flag(a.home_country)} {a.home_city}</span>}
                <span className="ml-auto"><Stars value={r.rating} size="text-xs" /></span>
              </div>
              <p className="m-0 text-sm text-gray-700">“{r.text}”</p>
              {proj && <p className="muted m-0 mt-1 text-xs">{proj.emoji} {proj.title}</p>}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

// ── Page ─────────────────────────────────────────────────────────

export default function OrganizationProfile() {
  const { id } = useParams();
  const org = findOrganization(Number(id));
  const [tab, setTab] = useState<Tab>("overview");
  const [viewer, setViewer] = useState<Viewer>("visitor");
  const [modal, setModal] = useState(false);
  const [requested, setRequested] = useState(false);
  const [following, setFollowing] = useState(false);
  const toast = useToast();

  const counts = useMemo(() => {
    if (!org) return null;
    return {
      projects: UPCOMING_PROJECTS.filter((p) => p.host_id === org.id || p.travellers.some((t) => t.organization_id === org.id)).length +
        PAST_PROJECTS.filter((p) => p.host_id === org.id || p.partner_ids.includes(org.id)).length,
      partners: partnersOf(org).length,
      people: participantsOfOrg(org.id).length,
    };
  }, [org]);

  if (!org || !counts) {
    return (
      <div className="container">
        <MockBanner />
        <p className="muted">Organisation not found.</p>
        <Link to="/app/explore/organizations" className="btn">Back to organisations</Link>
      </div>
    );
  }

  const rating = averageRating(org);
  const isPartner = viewer !== "visitor";

  return (
    <div className="container wide">
      <MockBanner>
        Fictional organisation.{" "}
        <label className="ml-1 inline-flex items-center gap-1 font-semibold">
          View as
          <select value={viewer} onChange={(e) => setViewer(e.target.value as Viewer)} className="mt-0 w-auto rounded border-amber-300 bg-white px-1 py-0 text-xs">
            <option value="visitor">Visitor</option>
            <option value="partner">Accepted partner</option>
            <option value="owner">Owner</option>
          </select>
        </label>
      </MockBanner>

      <Link to="/app/explore/organizations" className="muted text-sm">← Organisations</Link>

      {/* Header */}
      <div className="card mt-2 overflow-hidden p-0">
        <div className="h-24" style={{ background: `linear-gradient(120deg, ${org.color}, ${org.color}88 60%, #ffd61755)` }} />
        <div className="flex flex-wrap items-end gap-4 px-5 pb-4">
          <div className="-mt-10 self-start rounded-2xl bg-white p-1 shadow-md">
            <OrgLogo org={org} size={80} />
          </div>
          <div className="min-w-0 flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="m-0 text-2xl">{org.name}</h1>
              {org.verified ? (
                <Chip tone="blue" title="Organisation ID verified by a National Agency">✔ Verified</Chip>
              ) : (
                <Chip tone="amber" title="OID not yet validated">Pending verification</Chip>
              )}
              {isPartner && viewer === "partner" && <Chip tone="green">🤝 Your partner</Chip>}
            </div>
            <p className="muted m-0 text-sm">
              {org.legal_name} · {label(ORG_TYPES, org.type)} · {flag(org.country)} {org.city}, {org.region}, {countryName(org.country)} · since {org.founded}
            </p>
            <p className="mt-1 mb-2 text-[15px] text-gray-800">{org.tagline}</p>
            <div className="flex flex-wrap items-center gap-2">
              <CopyField label="OID" value={org.oid} />
              {org.pic && <CopyField label="PIC" value={org.pic} />}
              <AccreditationBadges keys={org.accreditations} compact />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {viewer === "owner" ? (
              <button className="btn secondary" onClick={() => toast.show("Edit mode is not part of the mock")}>✎ Edit profile</button>
            ) : viewer === "partner" ? (
              <button className="btn" onClick={() => toast.show(`Message sent to ${org.contacts[0]?.name}`)}>✉ Message</button>
            ) : (
              <button className="btn" disabled={requested} onClick={() => setModal(true)}>
                {requested ? "✓ Request sent" : "🤝 Request partnership"}
              </button>
            )}
            <button className="btn secondary" onClick={() => setFollowing((f) => !f)}>
              {following ? "★ Following" : "☆ Follow"}
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile icon="📁" value={org.stats.coordinated} label="projects coordinated" />
        <StatTile icon="🤝" value={org.stats.partnered} label="as partner" />
        <StatTile icon="✈" value={org.stats.sent} label="participants sent" />
        <StatTile icon="🏠" value={org.stats.hosted} label="participants hosted" />
        <StatTile icon="📜" value={org.stats.youthpass} label="Youthpass issued" tone="green" />
        <StatTile icon="⭐" value={rating ? rating.toFixed(1) : "—"} label={`${org.reviews.length} reviews`} tone="amber" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              ["overview", "Overview"],
              ["projects", "Projects", counts.projects],
              ["network", "Network", counts.partners],
              ["people", "People", counts.people],
              ["reviews", "Reviews", org.reviews.length],
            ]}
          />
          {tab === "overview" && <Overview org={org} />}
          {tab === "projects" && <Projects org={org} />}
          {tab === "network" && <Network org={org} />}
          {tab === "people" && <People org={org} viewer={viewer} />}
          {tab === "reviews" && <Reviews org={org} />}
        </div>

        {/* Sidebar */}
        <aside>
          {org.partner_call && (
            <div className="card border-eu-yellow bg-eu-yellow/10">
              <p className="m-0 text-xs font-semibold tracking-wide text-gray-600 uppercase">🤝 Looking for partners</p>
              <strong className="mt-1 block text-sm">{org.partner_call.title}</strong>
              <p className="muted my-1 text-xs">
                {org.partner_call.action} · {action(org.partner_call.action)?.label} · deadline {formatDate(org.partner_call.deadline, { day: "numeric", month: "short", year: "numeric" })}
              </p>
              <p className="my-2 text-sm text-gray-700">{org.partner_call.description}</p>
              <p className="m-0 text-xs text-gray-600">
                Wanted: {org.partner_call.looking_for.map((c) => `${flag(c)} ${countryName(c)}`).join(", ")}
              </p>
              {viewer === "visitor" && !requested && (
                <button className="btn mt-3 w-full py-1.5 text-xs" onClick={() => setModal(true)}>Express interest</button>
              )}
            </div>
          )}

          <Section title="Key facts">
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-gray-500">Type</dt><dd className="m-0">{label(ORG_TYPES, org.type)}</dd>
              <dt className="text-gray-500">Founded</dt><dd className="m-0">{org.founded}</dd>
              <dt className="text-gray-500">Non-profit</dt><dd className="m-0">{org.non_profit ? "Yes" : "No"}</dd>
              <dt className="text-gray-500">Public body</dt><dd className="m-0">{org.public_body ? "Yes" : "No"}</dd>
              <dt className="text-gray-500">Staff</dt><dd className="m-0">{org.staff}</dd>
              <dt className="text-gray-500">Volunteers</dt><dd className="m-0">{org.volunteers}</dd>
              {org.members && (<><dt className="text-gray-500">Members</dt><dd className="m-0">{org.members}</dd></>)}
              <dt className="text-gray-500">Website</dt>
              <dd className="m-0 truncate text-eu-blue">{org.website}</dd>
            </dl>
          </Section>

          <Section title="Contact">
            {isPartner ? (
              <ul className="clean text-sm">
                {org.contacts.map((c) => (
                  <li key={c.name} className="py-1">
                    <strong>{c.name}</strong> <span className="muted text-xs">· {c.role}</span>
                    <div className="text-xs text-eu-blue">{c.name.split(" ")[0].toLowerCase()}@{org.website}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-lg bg-gray-50 p-3 text-center">
                <p className="m-0 text-2xl">🔒</p>
                <p className="muted m-0 text-xs">Contact details are shared once a partnership is accepted.</p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-1 text-xs">
              {org.social.instagram && <Chip>📷 {org.social.instagram}</Chip>}
              {org.social.facebook && <Chip>👍 {org.social.facebook}</Chip>}
              {org.social.youtube && <Chip>▶ {org.social.youtube}</Chip>}
            </div>
          </Section>

          <Section title="Location">
            <ArcMap height={180} arcs={[]} points={[{ id: org.id, coord: org.coords, color: org.color, kind: "star", label: org.city }]} />
          </Section>
        </aside>
      </div>

      {modal && (
        <PartnershipModal
          org={org}
          onClose={() => setModal(false)}
          onSent={() => {
            setModal(false);
            setRequested(true);
            toast.show(`Partnership request sent to ${org.name}`);
          }}
        />
      )}
      <Toast message={toast.message} />
    </div>
  );
}
