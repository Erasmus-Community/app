import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import { EXPERTISES } from "../organization/constants";
import { Button, Select, TextField } from "../../shared/ui";
import type { DirectoryOrg, PartnershipEntry, PartnershipsResponse } from "./types";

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
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [expertise, setExpertise] = useState("");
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
      const data = await apiClient.get<DirectoryOrg[]>(`/api/v1/organizations?${params.toString()}`);
      setOrgs(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, country, expertise]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const requestPartnership = async (org: DirectoryOrg) => {
    const message = window.prompt(`Add a short message to ${org.name} (optional):`) ?? undefined;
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
  const remove = (id: number) => {
    if (!window.confirm("Remove this partnership request/partnership?")) return;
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
