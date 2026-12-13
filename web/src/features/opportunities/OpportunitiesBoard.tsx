import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import {
  CATEGORIES,
  KEY_ACTIONS,
  PROJECT_TYPES,
  categoryLabel,
  projectTypeLabel,
  recruitmentBadgeClass,
  recruitmentLabel,
} from "../organization/constants";
import { Button, Checkbox, Select, TextField, useDialog } from "../../shared/ui";
import type { MyApplication, Opportunity } from "./types";

// ── Opportunity card ─────────────────────────────────────────────

function OpportunityCard({
  opportunity,
  onApplied,
}: {
  opportunity: Opportunity;
  onApplied: () => void;
}) {
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const o = opportunity;
  const dialog = useDialog();

  const apply = async () => {
    const text = await dialog.prompt({
      title: `Apply to “${o.title}”`,
      label: "Why do you want to join? (optional)",
      placeholder: "Your motivation, relevant experience, languages…",
      multiline: true,
      confirmLabel: "Send application",
    });
    if (text === null) return;
    const message = text || undefined;
    setApplying(true);
    setError(null);
    try {
      await apiClient.post(`/api/v1/projects/${o.id}/applications`, { message });
      onApplied();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="card">
      <div className="row mb-1">
        <div>
          <Link to={`/app/projects/${o.id}`} className="font-semibold hover:underline">{o.title}</Link>
          <span className={`${recruitmentBadgeClass(o.recruitment_status)} ml-2`}>
            {recruitmentLabel(o.recruitment_status)}
          </span>
          {o.spots_left != null && (
            <span className="muted ml-2 text-xs">
              {o.spots_left} spot{o.spots_left !== 1 ? "s" : ""} left
            </span>
          )}
        </div>
        <div>
          {o.my_application ? (
            <span className={o.my_application.status === "accepted" ? "badge open" : o.my_application.status === "pending" ? "badge pending" : "badge"}>
              Application {o.my_application.status}
            </span>
          ) : o.is_participant ? (
            <span className="badge open">Participating</span>
          ) : o.is_owner ? (
            <span className="badge">Your project</span>
          ) : (
            <Button className="px-3 py-1 text-xs" loading={applying} loadingText="Applying…" onClick={apply}>
              Apply
            </Button>
          )}
        </div>
      </div>
      <p className="muted my-1 text-xs">
        <Link to={`/app/organizations/${o.organization.id}`} className="hover:underline">
          {o.organization.name}
        </Link>
        {" · "}{countryName(o.organization.country)}
        {o.venue_country && <> · venue: {countryName(o.venue_country)}</>}
        {(o.starts_on || o.ends_on) && <> · {[o.starts_on, o.ends_on].filter(Boolean).join(" → ")}</>}
      </p>
      <div className="mb-1 flex flex-wrap gap-1">
        <span className="badge">{o.key_action}</span>
        <span className="badge">{projectTypeLabel(o.project_type)}</span>
        {o.categories.map((c) => <span key={c} className="badge open">{categoryLabel(c)}</span>)}
      </div>
      {o.description && <p className="my-2 text-sm">{o.description}</p>}
      {error && <p className="error text-xs">{error}</p>}
    </div>
  );
}

// ── My applications ──────────────────────────────────────────────

function MyApplications({ refreshKey }: { refreshKey: number }) {
  const [applications, setApplications] = useState<MyApplication[]>([]);
  const dialog = useDialog();

  const load = useCallback(() => {
    apiClient.get<MyApplication[]>("/api/v1/me/applications").then(setApplications).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const withdraw = async (id: number) => {
    const ok = await dialog.confirm({
      title: "Withdraw application?",
      message: "The organization will no longer see it. You can apply again while the call is open.",
      confirmLabel: "Withdraw",
      danger: true,
    });
    if (!ok) return;
    await apiClient.delete(`/api/v1/applications/${id}`);
    load();
  };

  if (applications.length === 0) return null;

  return (
    <div className="card mb-4">
      <h2 className="mt-0">Your applications</h2>
      <ul className="clean">
        {applications.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-2 text-sm last:border-0">
            <div className="min-w-0 flex-1">
              <Link to={`/app/projects/${a.project.id}`} className="font-medium hover:underline">{a.project.title}</Link>
              <span className="muted ml-2 text-xs">
                <Link to={`/app/organizations/${a.project.organization.id}`} className="hover:underline">
                  {a.project.organization.name}
                </Link>
              </span>
            </div>
            <span className={a.status === "accepted" ? "badge open" : a.status === "pending" ? "badge pending" : "badge"}>
              {a.status}
            </span>
            {a.status === "pending" && (
              <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => withdraw(a.id)}>
                Withdraw
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Main board ───────────────────────────────────────────────────

export default function OpportunitiesBoard() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [q, setQ] = useState("");
  const [venueCountry, setVenueCountry] = useState("");
  const [projectType, setProjectType] = useState("");
  const [keyAction, setKeyAction] = useState("");
  const [category, setCategory] = useState("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (venueCountry) params.set("venue_country", venueCountry);
      if (projectType) params.set("project_type", projectType);
      if (keyAction) params.set("key_action", keyAction);
      if (category) params.set("category", category);
      if (urgentOnly) params.set("urgent", "true");
      setOpportunities(await apiClient.get<Opportunity[]>(`/api/v1/opportunities?${params.toString()}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, venueCountry, projectType, keyAction, category, urgentOnly]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const handleApplied = () => {
    load();
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="container wide">
      <h1>Open calls</h1>
      <p className="muted mt-1">
        Erasmus+ projects currently looking for participants. Urgent calls are listed first.
      </p>

      <MyApplications refreshKey={refreshKey} />

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField
          label="Search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Project title…"
          className="flex-1"
        />
        <Select label="Venue country" value={venueCountry} onChange={(e) => setVenueCountry(e.target.value)} options={COUNTRIES} placeholder="Anywhere" />
        <Select label="Project type" value={projectType} onChange={(e) => setProjectType(e.target.value)} options={PROJECT_TYPES} placeholder="All types" />
        <Select
          label="Key action"
          value={keyAction}
          onChange={(e) => setKeyAction(e.target.value)}
          options={KEY_ACTIONS.map((k) => [k, k] as [string, string])}
          placeholder="All"
        />
        <Select label="Erasmus+ priority" value={category} onChange={(e) => setCategory(e.target.value)} options={CATEGORIES} placeholder="All priorities" />
        <Checkbox label="Urgent only" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} />
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : opportunities.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No open calls match your filters.</p>
        </div>
      ) : (
        opportunities.map((o) => (
          <OpportunityCard key={o.id} opportunity={o} onApplied={handleApplied} />
        ))
      )}
    </div>
  );
}
