import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { Select, TextArea } from "../../shared/ui";
import { projectTypeLabel } from "../organization/constants";
import { UPCOMING_PROJECTS } from "../upcoming/mockData";
import { daysUntil, flag, formatDate, relativeDays, spotsLeft } from "../upcoming/utils";
import ArcMap from "./ArcMap";
import { Avatar, Chip, EmptyState, LanguageBar, MockBanner, OrgLogo, Section, StatTile, Toast, useToast } from "./components";
import { findOrganization } from "./data/organizations";
import { findParticipant, participantStats, type MockParticipant } from "./data/participants";
import {
  BARRIERS,
  INCLUSION_SUPPORT_EUR,
  KEY_COMPETENCES,
  OPEN_TO,
  THEMES,
  action,
  competence,
  distanceBand,
  label,
  roleLabel,
} from "./data/reference";

type Viewer = "public" | "organisation" | "me";

const STATUS_TONE = { confirmed: "blue", booked: "green", pending: "amber" } as const;
const STATUS_LABEL = { confirmed: "Confirmed", booked: "Ticket booked", pending: "Pending" } as const;

// ── Pieces ───────────────────────────────────────────────────────

function CompetenceBars({ counts, total }: { counts: Record<string, number>; total: number }) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <ul className="clean grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
      {KEY_COMPETENCES.map((c) => {
        const n = counts[c.key] ?? 0;
        return (
          <li key={c.key} className="flex items-center gap-2" title={`${n} of ${total} Youthpass certificates`}>
            <span className="w-5 text-center">{c.icon}</span>
            <span className="w-40 shrink-0 truncate text-xs text-gray-700">{c.label}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
              <span className="block h-full rounded-full bg-gradient-to-r from-eu-blue to-sky-500" style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="w-4 text-right text-xs font-semibold text-gray-600">{n}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Locked({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-gray-50 p-3 text-center">
      <p className="m-0 text-xl">🔒</p>
      <p className="muted m-0 text-xs">{children}</p>
    </div>
  );
}

function InviteModal({ p, onClose, onSent }: { p: MockParticipant; onClose: () => void; onSent: (title: string) => void }) {
  const options = UPCOMING_PROJECTS.filter((x) => spotsLeft(x) > 0 && !p.upcoming.some((u) => u.project.id === x.id));
  const [projectId, setProjectId] = useState(String(options[0]?.id ?? ""));
  const [msg, setMsg] = useState(`Hi ${p.name.split(" ")[0]}! We think you'd be a great fit for this project.`);
  const project = options.find((x) => String(x.id) === projectId);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="mt-0 mb-3 text-base">Invite {p.name} to a project</h3>
        <Select
          className="mb-3 flex flex-col"
          label="Project"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          options={options.map((x) => [String(x.id), `${flag(x.venue_country)} ${x.title} · ${formatDate(x.starts_on)}`] as [string, string])}
          placeholder=""
        />
        {project && (
          <p className="muted mt-0 text-xs">
            {spotsLeft(project)} places left · {project.languages.join(", ")} · goes through {p.organization_name} as sending organisation
          </p>
        )}
        <TextArea label="Message" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={!project} onClick={() => project && onSent(project.title)}>Send invite</button>
        </div>
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────

export default function ParticipantProfile() {
  const { id } = useParams();
  const p = findParticipant(Number(id));
  const [viewer, setViewer] = useState<Viewer>("public");
  const [invite, setInvite] = useState(false);
  const [endorsed, setEndorsed] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const toast = useToast();

  const stats = useMemo(() => (p ? participantStats(p) : null), [p]);

  if (!p || !stats) {
    return (
      <div className="container">
        <MockBanner />
        <p className="muted">Participant not found.</p>
        <Link to="/app/explore/participants" className="btn">Back to participants</Link>
      </div>
    );
  }

  const org = p.organization_id ? findOrganization(p.organization_id) : undefined;
  const canSeePrivate = viewer !== "public";
  const greenShare = stats.mobilities ? Math.round((stats.green / stats.mobilities) * 100) : 0;
  const grants = p.history.reduce((n, m) => n + m.grant, 0);
  const history = showAllHistory ? p.history : p.history.slice(0, 3);

  const arcs = [
    ...p.history.map((m) => ({ id: `h${m.project.id}`, from: p.home, to: m.project.venue, color: m.green ? "#16a34a" : "#1f4e9c", width: 2 })),
    ...p.upcoming.map((u) => ({ id: `u${u.project.id}`, from: p.home, to: u.project.venue, color: "#d97706", dashed: true, width: 2.5 })),
  ];
  const venuePoints = [
    ...p.history.map((m) => ({ id: `h${m.project.id}`, coord: m.project.venue, color: m.green ? "#16a34a" : "#1f4e9c", label: `${m.project.title} · ${m.project.venue_city}` })),
    ...p.upcoming.map((u) => ({ id: `u${u.project.id}`, coord: u.project.venue, color: "#d97706", label: `${u.project.title} (upcoming)` })),
  ];

  return (
    <div className="container wide">
      <MockBanner>
        Fictional person.{" "}
        <label className="ml-1 inline-flex items-center gap-1 font-semibold">
          View as
          <select value={viewer} onChange={(e) => setViewer(e.target.value as Viewer)} className="mt-0 w-auto rounded border-amber-300 bg-white px-1 py-0 text-xs">
            <option value="public">Another member</option>
            <option value="organisation">Sending organisation</option>
            <option value="me">{p.name.split(" ")[0]} (self)</option>
          </select>
        </label>
      </MockBanner>

      <Link to="/app/explore/participants" className="muted text-sm">← Participants</Link>

      {/* Header */}
      <div className="card mt-2 overflow-hidden p-0">
        <div className="relative h-28" style={{ background: `linear-gradient(120deg, ${p.color}, #1f4e9c 70%)` }}>
          <div className="absolute top-3 right-4 text-3xl tracking-widest opacity-80">{flag(p.home_country)}</div>
        </div>
        <div className="flex flex-wrap items-end gap-4 px-5 pb-4">
          <div className="relative z-10 -mt-12 self-start">
            <Avatar name={p.name} color={p.color} size={96} ring />
          </div>
          <div className="min-w-0 flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="m-0 text-2xl">{p.name}</h1>
              {p.verified_by_org && <Chip tone="blue" title="Identity confirmed by sending organisation">✔ Verified</Chip>}
              {p.looking_for_opportunities && <Chip tone="green">● Open to opportunities</Chip>}
              {canSeePrivate && <Chip>{p.age} years</Chip>}
            </div>
            <p className="m-0 text-[15px] text-gray-800">{p.headline}</p>
            <p className="muted m-0 text-sm">
              {flag(p.home_country)} {p.home_city}, {countryName(p.home_country)} ·{" "}
              {org ? (
                <Link to={`/app/explore/organizations/${org.id}`} className="text-eu-blue">{org.name}</Link>
              ) : (
                p.organization_name
              )}{" "}
              · member since {formatDate(p.joined, { month: "short", year: "numeric" })} · active{" "}
              {p.last_active_days === 0 ? "today" : `${p.last_active_days}d ago`}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {p.badges.map((b) => (
                <Chip key={b.key} tone="yellow" title={b.hint}>{b.icon} {b.label}</Chip>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {viewer === "me" ? (
              <button className="btn secondary" onClick={() => toast.show("Editing is not part of the mock")}>✎ Edit profile</button>
            ) : (
              <>
                <button className="btn" onClick={() => setInvite(true)}>✉ Invite to project</button>
                <button
                  className="btn secondary"
                  disabled={endorsed}
                  onClick={() => {
                    setEndorsed(true);
                    toast.show(`You endorsed ${p.name.split(" ")[0]}`);
                  }}
                >
                  {endorsed ? "✓ Endorsed" : "👍 Endorse"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile icon="🎒" value={stats.mobilities} label="mobilities" />
        <StatTile icon="🌍" value={stats.countries.size} label="countries" />
        <StatTile icon="📆" value={stats.days} label="days abroad" />
        <StatTile icon="🛤" value={stats.km.toLocaleString()} label="km travelled" />
        <StatTile icon="🚆" value={`${greenShare}%`} label="green travel" tone="green" />
        <StatTile icon="📜" value={stats.youthpass} label="Youthpass" tone="amber" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <Section title="About">
            <p className="m-0 text-[15px] leading-relaxed text-gray-800">{p.bio}</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {p.interests.map((i) => (
                <Chip key={i}>{label(THEMES, i)}</Chip>
              ))}
            </div>
          </Section>

          {p.upcoming.length > 0 && (
            <Section title="Upcoming trips">
              <ul className="clean">
                {p.upcoming.map((u) => {
                  const band = distanceBand(u.km);
                  return (
                    <li key={u.project.id} className="flex flex-wrap items-center gap-3 border-b border-gray-100 py-3 last:border-0">
                      <div className="flex w-14 flex-col items-center rounded-lg bg-amber-50 py-1 text-amber-800">
                        <span className="text-[10px] font-semibold uppercase">{formatDate(u.project.starts_on, { month: "short" })}</span>
                        <span className="text-lg leading-none font-bold">{formatDate(u.project.starts_on, { day: "numeric" })}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <strong className="text-sm">{u.project.title}</strong>
                          <Chip tone={STATUS_TONE[u.status]}>{STATUS_LABEL[u.status]}</Chip>
                        </div>
                        <p className="muted m-0 text-xs">
                          {flag(u.project.venue_country)} {u.project.venue_city} · {u.project.key_action} · {projectTypeLabel(u.project.project_type)} · starts{" "}
                          {relativeDays(daysUntil(u.project.starts_on))}
                        </p>
                        <p className="m-0 mt-1 text-xs text-gray-600">
                          {p.home_city} → {u.project.venue_city}: <strong>{u.km.toLocaleString()} km</strong> · band {band.label} ·{" "}
                          {u.green ? "🚆 green travel" : "✈ standard travel"} · travel support ≈ <strong>€{u.grant}</strong>
                        </p>
                      </div>
                      <Link to={`/app/upcoming/${u.project.id}/flights`} className="btn secondary px-3 py-1 text-xs">✈ Flight map</Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          <Section
            title={`Mobility history (${p.history.length})`}
            action={p.history.length > 0 && <span className="muted text-xs">≈ €{grants.toLocaleString()} travel support received</span>}
          >
            {p.history.length === 0 ? (
              <EmptyState>🌟 No mobilities yet — {p.name.split(" ")[0]} is getting ready for a first Erasmus+ experience.</EmptyState>
            ) : (
              <ol className="relative m-0 list-none border-l-2 border-gray-100 pl-5">
                {history.map((m) => {
                  const host = findOrganization(m.project.host_id);
                  return (
                    <li key={m.project.id} className="relative mb-5 last:mb-0">
                      <span className="absolute top-0.5 -left-[31px] flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-blue-50 text-sm shadow">
                        {m.project.emoji}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <strong className="text-sm">{m.project.title}</strong>
                        <Chip tone={m.role === "participant" ? "gray" : "purple"}>{roleLabel(m.role)}</Chip>
                        {m.youthpass && <Chip tone="amber">📜 Youthpass</Chip>}
                        {m.green && <Chip tone="green">🚆 Green</Chip>}
                      </div>
                      <p className="muted m-0 text-xs">
                        {m.project.action} · {action(m.project.action)?.label} · {flag(m.project.venue_country)} {m.project.venue_city} ·{" "}
                        {formatDate(m.project.starts_on, { day: "numeric", month: "short", year: "numeric" })} → {formatDate(m.project.ends_on)}
                        {host && (
                          <>
                            {" "}· hosted by <Link to={`/app/explore/organizations/${host.id}`} className="text-eu-blue">{host.name}</Link>
                          </>
                        )}
                      </p>
                      {m.competences.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {m.competences.map((c) => (
                            <span key={c} className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-800">
                              {competence(c)?.icon} {competence(c)?.label}
                            </span>
                          ))}
                        </div>
                      )}
                      {m.reflection && <p className="mt-1 mb-0 border-l-2 border-eu-yellow pl-2 text-sm text-gray-700 italic">“{m.reflection}”</p>}
                      <p className="m-0 mt-1 text-[11px] text-gray-400">
                        {m.km.toLocaleString()} km one way · band {distanceBand(m.km).label} · ≈ €{m.grant} travel support
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
            {p.history.length > 3 && (
              <button className="mt-2 cursor-pointer border-0 bg-transparent p-0 text-sm text-eu-blue" onClick={() => setShowAllHistory((s) => !s)}>
                {showAllHistory ? "Show less" : `Show all ${p.history.length}`}
              </button>
            )}
          </Section>

          <Section title="Key competences (from Youthpass)">
            {stats.youthpass === 0 ? (
              <EmptyState>No Youthpass certificates yet.</EmptyState>
            ) : (
              <>
                <CompetenceBars counts={stats.competences} total={stats.youthpass} />
                <p className="muted mt-3 mb-0 text-xs">
                  Based on the 8 Key Competences for Lifelong Learning (2018) recorded on {stats.youthpass} Youthpass certificate
                  {stats.youthpass !== 1 ? "s" : ""}.
                </p>
              </>
            )}
          </Section>

          <Section title="Travel map">
            <ArcMap
              height={320}
              arcs={arcs}
              points={[{ id: "home", coord: p.home, color: p.color, kind: "star" as const, label: `${p.home_city} (home)` }, ...venuePoints]}
            />
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-600">
              <span><span className="mr-1 inline-block w-4 border-t-2 border-eu-blue" />Standard travel</span>
              <span><span className="mr-1 inline-block w-4 border-t-2 border-green-600" />Green travel</span>
              <span><span className="mr-1 inline-block w-4 border-t-2 border-dashed border-amber-600" />Upcoming</span>
            </div>
          </Section>

          <Section title={`Endorsements (${p.endorsements.length + (endorsed ? 1 : 0)})`}>
            {p.endorsements.length === 0 && !endorsed && <EmptyState>No endorsements yet.</EmptyState>}
            <ul className="clean">
              {endorsed && (
                <li className="border-b border-gray-100 py-2 text-sm">
                  <strong>You</strong> <span className="muted text-xs">· just now</span>
                </li>
              )}
              {p.endorsements.map((e, i) => {
                const o = findOrganization(e.org_id)!;
                return (
                  <li key={i} className="flex gap-3 border-b border-gray-100 py-3 last:border-0">
                    <OrgLogo org={o} size={36} />
                    <div>
                      <p className="m-0 text-sm text-gray-800">“{e.text}”</p>
                      <p className="muted m-0 text-xs">
                        {e.author}, <Link to={`/app/explore/organizations/${o.id}`} className="text-eu-blue">{o.name}</Link> ·{" "}
                        <Chip className="ml-1">{e.skill}</Chip>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>

        {/* Sidebar */}
        <aside>
          <Section title="Languages">
            {p.languages.map((l) => (
              <LanguageBar key={l.code} code={l.code} level={l.level} />
            ))}
            <p className="muted mt-2 mb-0 text-[11px]">Self-assessed, Common European Framework of Reference (A1–C2).</p>
          </Section>

          <Section title="Availability">
            <p className="m-0 text-sm">
              Available from <strong>{formatDate(p.available_from, { month: "long", year: "numeric" })}</strong>
            </p>
            <p className="mt-2 mb-1 text-xs font-semibold text-gray-500">Open to</p>
            <div className="flex flex-wrap gap-1">
              {p.open_to.map((o) => (
                <Chip key={o} tone="green">{label(OPEN_TO, o)}</Chip>
              ))}
            </div>
            <p className="mt-2 mb-1 text-xs font-semibold text-gray-500">Roles</p>
            <div className="flex flex-wrap gap-1">
              {p.roles.map((r) => (
                <Chip key={r} tone="purple">{roleLabel(r)}</Chip>
              ))}
            </div>
          </Section>

          {(p.discover_eu || p.socials.instagram || p.socials.linkedin) && (
            <Section title="More">
              <ul className="clean text-sm">
                {p.discover_eu && <li className="py-0.5">🎫 DiscoverEU traveller ({p.discover_eu})</li>}
                {p.socials.instagram && <li className="py-0.5">📷 {p.socials.instagram}</li>}
                {p.socials.linkedin && <li className="py-0.5">💼 linkedin/{p.socials.linkedin}</li>}
                {viewer === "me" && <li className="py-0.5 text-eu-blue">⬇ Export as Europass CV (mock)</li>}
              </ul>
            </Section>
          )}

          <Section title={<span>🔒 Private information</span>}>
            {!canSeePrivate ? (
              <Locked>Only {p.name.split(" ")[0]} and their sending organisation can see contact, health and support details.</Locked>
            ) : (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-gray-500">Email</dt><dd className="m-0 truncate">{p.private.email}</dd>
                <dt className="text-gray-500">Phone</dt><dd className="m-0">{p.private.phone}</dd>
                <dt className="text-gray-500">Born</dt><dd className="m-0">{formatDate(p.private.birth_date, { day: "numeric", month: "short", year: "numeric" })}</dd>
                <dt className="text-gray-500">Dietary</dt><dd className="m-0">{p.private.dietary.join(", ") || "None"}</dd>
                <dt className="text-gray-500">Access</dt><dd className="m-0">{p.private.accessibility ?? "No specific needs"}</dd>
                <dt className="text-gray-500">Emergency</dt><dd className="m-0">{p.private.emergency_contact}</dd>
                <dt className="text-gray-500">ID valid</dt>
                <dd className="m-0">
                  {formatDate(p.private.id_document_valid_until, { month: "short", year: "numeric" })}
                </dd>
                <dt className="text-gray-500">EHIC</dt><dd className="m-0">{p.private.ehic ? "✓ Has card" : "⚠ Missing"}</dd>
              </dl>
            )}
          </Section>

          {canSeePrivate && (
            <Section title="Inclusion support">
              {p.private.fewer_opportunities.length === 0 ? (
                <p className="muted m-0 text-sm">No barriers declared.</p>
              ) : (
                <>
                  <p className="mt-0 mb-2 text-sm text-gray-700">Participant with fewer opportunities, facing:</p>
                  <div className="flex flex-wrap gap-1">
                    {p.private.fewer_opportunities.map((b) => (
                      <Chip key={b} tone="purple">{label(BARRIERS, b)}</Chip>
                    ))}
                  </div>
                  <p className="muted mt-2 mb-0 text-xs">
                    Eligible for inclusion support (≈ €{INCLUSION_SUPPORT_EUR} per participant to the organisation, plus exceptional costs if needed).
                    Never shown to hosts or other members.
                  </p>
                </>
              )}
            </Section>
          )}
        </aside>
      </div>

      {invite && (
        <InviteModal
          p={p}
          onClose={() => setInvite(false)}
          onSent={(title) => {
            setInvite(false);
            toast.show(`Invite to “${title}” sent`);
          }}
        />
      )}
      <Toast message={toast.message} />
    </div>
  );
}
