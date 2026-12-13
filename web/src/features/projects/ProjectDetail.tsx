import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { countryName } from "../../shared/constants/countries";
import { Button, useDialog } from "../../shared/ui";
import ApplicationPanel from "./ApplicationPanel";
import {
  FUNDING_LABELS,
  PHASE_LABELS,
  formatEuros,
  fundingBadgeClass,
  categoryLabel,
  phaseBadgeClass,
  projectTypeLabel,
  recruitmentBadgeClass,
  recruitmentLabel,
} from "../organization/constants";
import type { ProjectDetail as ProjectDetailData } from "./types";

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;

function ApplyAction({ project, onChange }: { project: ProjectDetailData; onChange: () => void }) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recruiting = project.recruitment_status === "open" || project.recruitment_status === "urgent";

  if (project.is_owner) return <span className="badge">Your project</span>;
  if (project.is_participant) return <span className="badge open">Participating</span>;
  if (project.my_application) {
    const s = project.my_application.status;
    return (
      <span className={s === "accepted" ? "badge open" : s === "pending" ? "badge pending" : "badge"}>
        Application {s}
      </span>
    );
  }
  if (!recruiting || project.phase === "past" || project.funding_status !== "approved") return null;

  const apply = async () => {
    const message = await dialog.prompt({
        title: `Apply to “${project.title}”`,
        label: "Why do you want to join? (optional)",
        placeholder: "Your motivation, relevant experience, languages…",
        multiline: true,
        confirmLabel: "Send application",
      });
    if (message === null) return;
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/api/v1/projects/${project.id}/applications`, { message: message || undefined });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-right">
      <Button loading={busy} loadingText="Applying…" onClick={apply}>Apply to join</Button>
      {error && <p className="error mt-1 text-xs">{error}</p>}
    </div>
  );
}

function ConcludeAction({ project, onChange }: { project: ProjectDetailData; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!project.is_owner || project.phase !== "past" || project.funding_status !== "approved") return null;

  const toggle = async (concluded: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await apiClient.patch(`/api/v1/projects/${project.id}/conclude`, { concluded });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mb-4 border border-eu-blue/20">
      {project.concluded_at ? (
        <div className="row">
          <p className="m-0 text-sm">
            Marked as concluded on {formatDate(project.concluded_at)}.
          </p>
          <Button variant="secondary" className="px-3 py-1 text-xs" loading={busy} loadingText="Saving…" onClick={() => toggle(false)}>
            Reopen
          </Button>
        </div>
      ) : (
        <div className="row">
          <p className="m-0 text-sm">
            This project has ended. Mark it as concluded once reporting is wrapped up.
          </p>
          <Button className="px-3 py-1 text-xs" loading={busy} loadingText="Saving…" onClick={() => toggle(true)}>
            Mark as concluded
          </Button>
        </div>
      )}
      {error && <p className="error mt-2 text-xs">{error}</p>}
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<ProjectDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!id) return;
    apiClient
      .get<ProjectDetailData>(`/api/v1/projects/${id}`)
      .then(setProject)
      .catch((err) => setError((err as Error).message));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error) return <div className="container"><p className="error">{error}</p></div>;
  if (!project) return <div className="container"><p className="muted">Loading…</p></div>;

  const p = project;
  const recruiting = p.recruitment_status === "open" || p.recruitment_status === "urgent";
  const funded = p.funding_status === "approved";

  return (
    <div className="container wide">
      <p className="muted mb-2 text-sm">
        <Link to={`/app/organizations/${p.organization.id}`} className="hover:underline">
          ← {p.organization.name}
        </Link>
      </p>

      <div className="card mb-4">
        <div className="row mb-2 items-start">
          <div>
            <h1 className="mb-1">{p.title}</h1>
            <div className="flex flex-wrap gap-1">
              {funded ? (
                <span className={phaseBadgeClass(p.phase)}>{PHASE_LABELS[p.phase]}</span>
              ) : (
                <span className={fundingBadgeClass(p.funding_status)}>{FUNDING_LABELS[p.funding_status]}</span>
              )}
              {p.concluded_at && <span className="badge open">Concluded</span>}
              <span className="badge">{p.key_action}</span>
              <span className="badge">{projectTypeLabel(p.project_type)}</span>
              {funded && recruiting && p.phase !== "past" && (
                <span className={recruitmentBadgeClass(p.recruitment_status)}>
                  {recruitmentLabel(p.recruitment_status)}
                  {p.spots_left != null ? ` · ${p.spots_left} spot${p.spots_left !== 1 ? "s" : ""} left` : ""}
                </span>
              )}
            </div>
          </div>
          <ApplyAction project={p} onChange={load} />
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="muted text-xs">Dates</dt>
            <dd className="m-0">
              {p.starts_on || p.ends_on
                ? [formatDate(p.starts_on), formatDate(p.ends_on)].filter(Boolean).join(" → ")
                : "To be announced"}
            </dd>
          </div>
          <div>
            <dt className="muted text-xs">Venue</dt>
            <dd className="m-0">{p.venue_country ? countryName(p.venue_country) : "To be announced"}</dd>
          </div>
          <div>
            <dt className="muted text-xs">Host organization</dt>
            <dd className="m-0">
              <Link to={`/app/organizations/${p.organization.id}`} className="hover:underline">
                {p.organization.name}
              </Link>
              <span className="muted"> · {countryName(p.organization.country)}</span>
            </dd>
          </div>
          <div>
            <dt className="muted text-xs">Budget</dt>
            <dd className="m-0">
              {p.grant_amount != null
                ? formatEuros(p.grant_amount)
                : funded ? "—" : p.funding_status === "rejected" ? "Not funded" : "Pending approval"}
            </dd>
          </div>
        </dl>

        {p.categories.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1">
            {p.categories.map((c) => (
              <span key={c} className="badge open">{categoryLabel(c)}</span>
            ))}
          </div>
        )}
      </div>

      <ApplicationPanel project={p} onChange={load} />
      <ConcludeAction project={p} onChange={load} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <div className="card">
            <h2 className="mt-0">Objectives</h2>
            {p.objectives.length > 0 ? (
              <ol className="my-0 space-y-1 pl-5 text-sm">
                {p.objectives.map((o, i) => <li key={i}>{o}</li>)}
              </ol>
            ) : (
              <p className="muted text-sm">No objectives listed yet.</p>
            )}
            {p.description && (
              <>
                <h2>About the project</h2>
                <p className="text-sm whitespace-pre-line">{p.description}</p>
              </>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="mt-0">Participants</h2>
          {!funded ? (
            <p className="muted text-sm">Participants are recruited once the grant is approved.</p>
          ) : p.participants ? (
            p.participants.length > 0 ? (
              <ul className="clean space-y-1">
                {p.participants.map((u) => (
                  <li key={u.id} className="text-sm">
                    <Link to={`/app/participants/${u.id}`} className="font-medium hover:underline">{u.name}</Link>
                    {u.current_country && <span className="muted text-xs"> · {countryName(u.current_country)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted text-sm">No participants yet.</p>
            )
          ) : (
            <p className="muted text-sm">
              {p.participants_count} participant{p.participants_count !== 1 ? "s" : ""}
              {p.spots ? ` of ${p.spots} spots` : ""}. The list is visible to the host, its partners and participants.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
