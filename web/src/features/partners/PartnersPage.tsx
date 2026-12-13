import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import { CATEGORIES, EXPERTISES, categoryLabel } from "../organization/constants";
import { Button, Select, TextField, useDialog } from "../../shared/ui";
import type { DirectoryOrg, PartnershipEntry, PartnershipsResponse } from "./types";
import type { ProjectInvitation } from "../projects/types";
import { FUNDING_LABELS, fundingBadgeClass } from "../organization/constants";

// ── Consortium invitations (grant applications) ──────────────────

function ProjectInvitations() {
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiClient.get<ProjectInvitation[]>("/api/v1/me/project_invitations").then(setInvitations).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const respond = async (inv: ProjectInvitation, action: "accept" | "decline") => {
    setError(null);
    try {
      await apiClient.patch(`/api/v1/projects/${inv.project.id}/partners/${inv.organization_id}/${action}`);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Only applications still being built or awaiting a decision are actionable/relevant here.
  const relevant = invitations.filter(
    (i) => i.status !== "declined" && (i.project.funding_status === "preparing" || i.project.funding_status === "submitted"),
  );
  if (relevant.length === 0) return null;

  return (
    <div className="card mb-4">
      <h2 className="mt-0">Project applications you're part of</h2>
      <ul className="clean">
        {relevant.map((inv) => (
          <li key={inv.project.id} className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-2 text-sm last:border-0">
            <div className="min-w-0 flex-1">
              <Link to={`/app/projects/${inv.project.id}`} className="font-medium hover:underline">{inv.project.title}</Link>
              <span className="muted ml-2 text-xs">
                coordinated by {inv.project.organization.name} ({countryName(inv.project.organization.country)})
                {inv.project.submission_deadline && <> · deadline {inv.project.submission_deadline}</>}
              </span>
              {inv.message && inv.status === "invited" && <p className="muted my-0.5 text-xs italic">“{inv.message}”</p>}
            </div>
            <span className={fundingBadgeClass(inv.project.funding_status)}>{FUNDING_LABELS[inv.project.funding_status]}</span>
            {inv.status === "invited" && inv.project.funding_status === "preparing" ? (
              <>
                <Button className="px-3 py-1 text-xs" onClick={() => respond(inv, "accept")}>Join</Button>
                <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => respond(inv, "decline")}>Decline</Button>
              </>
            ) : (
              <span className="badge open">{inv.status}</span>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="error text-xs">{error}</p>}
    </div>
  );
}

// ── Partnership row ──────────────────────────────────────────────

function PartnershipRow({
  entry,
  onAccept,
  onDecline,
  onRemove,
}: {
  entry: PartnershipEntry;
  onAccept?: (id: number) => void;
  onDecline?: (id: number) => void;
  onRemove?: (id: number) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-2 last:border-0">
      <div className="min-w-0 flex-1">
        <Link to={`/app/organizations/${entry.organization.id}`} className="font-medium hover:underline">
          {entry.organization.name}
        </Link>
        <span className="muted ml-2 text-xs">{countryName(entry.organization.country)}</span>
        {entry.message && <p className="muted my-0.5 text-xs italic">“{entry.message}”</p>}
      </div>
      {entry.status === "pending" && entry.direction === "incoming" && (
        <>
          <Button className="px-3 py-1 text-xs" onClick={() => onAccept?.(entry.id)}>Accept</Button>
          <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onDecline?.(entry.id)}>Decline</Button>
        </>
      )}
      {entry.status === "pending" && entry.direction === "outgoing" && (
        <>
          <span className="badge pending">Sent</span>
          <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onRemove?.(entry.id)}>Withdraw</Button>
        </>
      )}
      {entry.status === "accepted" && (
        <>
          <span className="badge open">Partner</span>
          <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onRemove?.(entry.id)}>End partnership</Button>
        </>
      )}
    </li>
  );
}

// ── Directory ────────────────────────────────────────────────────

function OrgDirectory({ onRequested }: { onRequested: () => void }) {
  const [orgs, setOrgs] = useState<DirectoryOrg[]>([]);
  const dialog = useDialog();
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [expertise, setExpertise] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (country) params.set("country", country);
      if (expertise) params.set("expertise", expertise);
      if (category) params.set("category", category);
      const data = await apiClient.get<DirectoryOrg[]>(`/api/v1/organizations?${params.toString()}`);
      setOrgs(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, country, expertise, category]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const requestPartnership = async (org: DirectoryOrg) => {
    const text = await dialog.prompt({
      title: `Partner with ${org.name}`,
      message: "Once they accept, you'll see each other's contact details and connections-only map pins.",
      label: "Message (optional)",
      placeholder: "Introduce your organization and what you'd like to do together…",
      multiline: true,
      confirmLabel: "Send request",
    });
    if (text === null) return;
    const message = text || undefined;
    setRequesting(org.id);
    try {
      await apiClient.post("/api/v1/partnerships", { organization_id: org.id, message });
      await load();
      onRequested();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRequesting(null);
    }
  };

  return (
    <div className="card">
      <h2 className="mt-0">Find organizations</h2>
      <div className="filters mb-3 flex flex-wrap gap-3">
        <TextField
          label="Search by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Organization name…"
          className="flex-1"
        />
        <Select label="Country" value={country} onChange={(e) => setCountry(e.target.value)} options={COUNTRIES} placeholder="All countries" />
        <Select
          label="Expertise"
          value={expertise}
          onChange={(e) => setExpertise(e.target.value)}
          options={EXPERTISES.map((x) => [x, x] as [string, string])}
          placeholder="All expertises"
        />
        <Select
          label="Erasmus+ priority"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={CATEGORIES}
          placeholder="All priorities"
        />
      </div>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : orgs.length === 0 ? (
        <p className="muted">No organizations match your filters.</p>
      ) : (
        <ul className="clean">
          {orgs.map((org) => (
            <li key={org.id} className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <Link to={`/app/organizations/${org.id}`} className="font-medium hover:underline">{org.name}</Link>
                <span className="muted ml-2 text-xs">{countryName(org.country)}</span>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {org.categories.map((c) => <span key={c} className="badge open">{categoryLabel(c)}</span>)}
                  {org.expertises.slice(0, 4).map((x) => <span key={x} className="badge">{x}</span>)}
                </div>
              </div>
              {org.is_mine ? (
                <span className="badge">Your org</span>
              ) : org.partnership?.status === "accepted" ? (
                <span className="badge open">Partner</span>
              ) : org.partnership?.status === "pending" ? (
                <span className="badge pending">{org.partnership.direction === "outgoing" ? "Request sent" : "Wants to partner"}</span>
              ) : org.partnership?.status === "declined" ? (
                <span className="badge">Declined</span>
              ) : (
                <Button
                  className="px-3 py-1 text-xs"
                  loading={requesting === org.id}
                  loadingText="Sending…"
                  onClick={() => requestPartnership(org)}
                >
                  Request partnership
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────

export default function PartnersPage() {
  const { me } = useAuth();
  const dialog = useDialog();
  const [data, setData] = useState<PartnershipsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = !!me?.user.is_owner;

  const load = useCallback(async () => {
    if (!isOwner) return;
    try {
      setData(await apiClient.get<PartnershipsResponse>("/api/v1/partnerships"));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [isOwner]);

  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const accept = (id: number) => act(() => apiClient.patch(`/api/v1/partnerships/${id}/accept`));
  const decline = (id: number) => act(() => apiClient.patch(`/api/v1/partnerships/${id}/decline`));
  const remove = async (id: number) => {
    const ok = await dialog.confirm({
      title: "Remove partnership?",
      message: "You'll lose access to each other's contact details and connections-only map pins. You can send a new request later.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    act(() => apiClient.delete(`/api/v1/partnerships/${id}`));
  };

  if (!isOwner) {
    return (
      <div className="container">
        <h1>Partners</h1>
        <p className="muted">
          Partnerships are managed by organization owners. Browse organizations on the{" "}
          <Link to="/app/alumni-map">alumni map</Link> instead.
        </p>
        <OrgDirectory onRequested={() => {}} />
      </div>
    );
  }

  return (
    <div className="container wide">
      <h1>Partners</h1>
      <p className="muted mt-1">
        Partner organizations can see each other's contact details and connections-only map pins.
      </p>
      {error && <p className="error">{error}</p>}

      <ProjectInvitations />

      {data && data.incoming.length > 0 && (
        <div className="card mb-4">
          <h2 className="mt-0">Incoming requests</h2>
          <ul className="clean">
            {data.incoming.map((p) => (
              <PartnershipRow key={p.id} entry={p} onAccept={accept} onDecline={decline} />
            ))}
          </ul>
        </div>
      )}

      <div className="card mb-4">
        <h2 className="mt-0">Your partners</h2>
        {data && data.partners.length === 0 && data.outgoing.length === 0 ? (
          <p className="muted">No partners yet — send a request from the directory below.</p>
        ) : (
          <ul className="clean">
            {data?.partners.map((p) => <PartnershipRow key={p.id} entry={p} onRemove={remove} />)}
            {data?.outgoing.map((p) => <PartnershipRow key={p.id} entry={p} onRemove={remove} />)}
          </ul>
        )}
      </div>

      <OrgDirectory onRequested={load} />
    </div>
  );
}
