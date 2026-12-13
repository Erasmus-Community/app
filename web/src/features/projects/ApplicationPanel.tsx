import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { countryName } from "../../shared/constants/countries";
import { Button, Select, useDialog } from "../../shared/ui";
import { FUNDING_LABELS, SUBMISSION_STEPS, formatEuros } from "../organization/constants";
import type { DirectoryOrg } from "../partners/types";
import type { ConsortiumPartner, ProjectDetail } from "./types";

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;

const daysUntil = (iso: string) =>
  Math.ceil((new Date(`${iso}T23:59:59`).getTime() - Date.now()) / 86_400_000);

/** Runs an API call with a shared busy/error state, then reloads the page data. */
function useAction(onChange: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

// ── Stage tracker ────────────────────────────────────────────────

function StageTracker({ project }: { project: ProjectDetail }) {
  const s = project.funding_status;
  const decided = s === "approved" || s === "rejected";
  const stages: { label: string; detail: string | null; state: "done" | "current" | "todo" | "failed" }[] = [
    {
      label: "Prepare",
      detail: s === "preparing" && project.submission_deadline ? `Deadline ${formatDate(project.submission_deadline)}` : null,
      state: s === "preparing" ? "current" : "done",
    },
    {
      label: "Submitted",
      detail: formatDate(project.submitted_at),
      state: s === "preparing" ? "todo" : s === "submitted" ? "current" : "done",
    },
    {
      label: decided ? FUNDING_LABELS[s] : "Decision",
      detail: formatDate(project.decided_at),
      state: s === "approved" ? "done" : s === "rejected" ? "failed" : "todo",
    },
  ];
  const dot = {
    done: "bg-green-600 text-white",
    current: "bg-eu-blue text-white ring-4 ring-eu-blue/15",
    todo: "bg-gray-200 text-gray-500",
    failed: "bg-red-500 text-white",
  };
  return (
    <ol className="m-0 flex items-start p-0">
      {stages.map((st, i) => (
        <li key={st.label} className="flex flex-1 list-none items-start">
          <div className="flex flex-col items-center text-center">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${dot[st.state]}`}>
              {st.state === "done" ? "✓" : st.state === "failed" ? "✕" : i + 1}
            </span>
            <span className="mt-1 text-xs font-semibold">{st.label}</span>
            {st.detail && <span className="muted text-[11px]">{st.detail}</span>}
          </div>
          {i < stages.length - 1 && (
            <span className={`mx-2 mt-3.5 h-0.5 flex-1 ${st.state === "done" ? "bg-green-600" : "bg-gray-200"}`} />
          )}
        </li>
      ))}
    </ol>
  );
}

// ── Submission checklist ─────────────────────────────────────────

function Checklist({ project, onChange }: { project: ProjectDetail; onChange: () => void }) {
  const editable = project.is_owner && project.funding_status === "preparing";
  const { busy, error, run } = useAction(onChange);
  const done = new Set(project.submission_steps_done);

  const toggle = (key: string) => {
    const next = new Set(done);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    run(() =>
      apiClient.patch(`/api/v1/projects/${project.id}`, { project: { submission_steps_done: [...next] } }),
    );
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="m-0 text-base">Submission checklist</h3>
        <span className="muted text-xs">{done.size}/{SUBMISSION_STEPS.length} done</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full bg-green-600 transition-all" style={{ width: `${(done.size / SUBMISSION_STEPS.length) * 100}%` }} />
      </div>
      <ul className="clean space-y-1.5">
        {SUBMISSION_STEPS.map(([key, label, hint]) => (
          <li key={key}>
            <label className={`flex items-start gap-2 font-normal ${editable ? "cursor-pointer" : ""}`}>
              <input
                type="checkbox"
                className="mt-1"
                checked={done.has(key)}
                disabled={!editable || busy}
                onChange={() => toggle(key)}
              />
              <span>
                <span className={`text-sm font-medium ${done.has(key) ? "text-gray-400 line-through" : ""}`}>{label}</span>
                <span className="muted block text-xs">{hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="error mt-2 text-xs">{error}</p>}
    </div>
  );
}

// ── Consortium ───────────────────────────────────────────────────

const partnerBadge = (s: ConsortiumPartner["status"]) =>
  s === "confirmed" ? "badge open" : s === "invited" ? "badge pending" : "badge";

function InvitePartner({ project, onChange }: { project: ProjectDetail; onChange: () => void }) {
  const [orgs, setOrgs] = useState<DirectoryOrg[] | null>(null);
  const [orgId, setOrgId] = useState("");
  const dialog = useDialog();
  const { busy, error, run } = useAction(() => {
    setOrgId("");
    onChange();
  });

  useEffect(() => {
    apiClient.get<DirectoryOrg[]>("/api/v1/organizations").then(setOrgs).catch(() => setOrgs([]));
  }, []);

  const taken = new Set([project.organization.id, ...project.partners.filter((p) => p.status !== "declined").map((p) => p.organization.id)]);
  // Existing partners from the network first, then everyone else.
  const options = (orgs ?? [])
    .filter((o) => !taken.has(o.id))
    .sort((a, b) => Number(b.partnership?.status === "accepted") - Number(a.partnership?.status === "accepted"))
    .map((o) => [String(o.id), `${o.name} (${countryName(o.country)})${o.partnership?.status === "accepted" ? " · partner" : ""}`] as [string, string]);

  return (
    <div className="mt-3 flex items-end gap-2">
      <Select
        label="Invite an organization"
        value={orgId}
        onChange={(e) => setOrgId(e.target.value)}
        options={options}
        placeholder={orgs ? "Choose an organization…" : "Loading…"}
        className="flex-1"
      />
      <Button
        className="mb-0.5 px-3 py-2 text-xs"
        disabled={!orgId}
        loading={busy}
        loadingText="Inviting…"
        onClick={async () => {
          const name = orgs?.find((o) => String(o.id) === orgId)?.name ?? "this organization";
          const message = await dialog.prompt({
            title: `Invite ${name}`,
            message: "They'll see this application and can join or decline the consortium.",
            label: "Message (optional)",
            placeholder: "Their role in the project, what you need from them (e.g. mandate letter by…)",
            multiline: true,
            confirmLabel: "Send invitation",
          });
          if (message === null) return;
          run(() => apiClient.post(`/api/v1/projects/${project.id}/partners`, { organization_id: Number(orgId), message }));
        }}
      >
        Invite
      </Button>
      {error && <p className="error text-xs">{error}</p>}
    </div>
  );
}

function Consortium({ project, onChange }: { project: ProjectDetail; onChange: () => void }) {
  const preparing = project.funding_status === "preparing";
  const { busy, error, run } = useAction(onChange);
  const vp = project.viewer_partner;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="m-0 text-base">Consortium</h3>
        <span className="muted text-xs">{project.confirmed_partners_count} confirmed</span>
      </div>
      <ul className="clean">
        <li className="flex items-center gap-2 border-b border-gray-100 py-1.5 text-sm">
          <Link to={`/app/organizations/${project.organization.id}`} className="flex-1 font-medium hover:underline">
            {project.organization.name}
          </Link>
          <span className="muted text-xs">{countryName(project.organization.country)}</span>
          <span className="badge">Coordinator</span>
        </li>
        {project.partners.map((p) => (
          <li key={p.organization.id} className="flex items-center gap-2 border-b border-gray-100 py-1.5 text-sm last:border-0">
            <Link to={`/app/organizations/${p.organization.id}`} className="flex-1 hover:underline">
              {p.organization.name}
            </Link>
            <span className="muted text-xs">{countryName(p.organization.country)}</span>
            <span className={partnerBadge(p.status)}>{p.status}</span>
            {project.is_owner && preparing && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => apiClient.delete(`/api/v1/projects/${project.id}/partners/${p.organization.id}`))}
                className="cursor-pointer border-0 bg-transparent p-0 text-xs text-red-400 hover:text-red-600"
                aria-label={`Remove ${p.organization.name}`}
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      {project.partners.length === 0 && <p className="muted my-2 text-xs">No partners invited yet.</p>}

      {vp?.status === "invited" && preparing && (
        <div className="mt-3 rounded-md bg-eu-yellow/20 p-3 text-sm">
          <p className="mt-0 mb-2 font-medium">Your organization is invited to join this application.</p>
          <div className="flex gap-2">
            <Button className="px-3 py-1 text-xs" loading={busy} loadingText="Saving…"
              onClick={() => run(() => apiClient.patch(`/api/v1/projects/${project.id}/partners/${vp.organization_id}/accept`))}>
              Join consortium
            </Button>
            <Button variant="secondary" className="px-3 py-1 text-xs" disabled={busy}
              onClick={() => run(() => apiClient.patch(`/api/v1/projects/${project.id}/partners/${vp.organization_id}/decline`))}>
              Decline
            </Button>
          </div>
        </div>
      )}

      {project.is_owner && preparing && <InvitePartner project={project} onChange={onChange} />}
      {error && <p className="error mt-2 text-xs">{error}</p>}
    </div>
  );
}

// ── Owner actions ────────────────────────────────────────────────

function FundingActions({ project, onChange }: { project: ProjectDetail; onChange: () => void }) {
  const { busy, error, run } = useAction(onChange);
  const dialog = useDialog();
  if (!project.is_owner) return null;
  const s = project.funding_status;
  const transition = (body: Record<string, unknown>) =>
    run(() => apiClient.patch(`/api/v1/projects/${project.id}/funding`, body));

  const missing = SUBMISSION_STEPS.length - project.submission_steps_done.length;
  const blockers = [
    project.confirmed_partners_count === 0 && "at least one confirmed partner",
    missing > 0 && `${missing} checklist item${missing !== 1 ? "s" : ""}`,
  ].filter(Boolean);

  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      {s === "preparing" && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={blockers.length > 0}
            loading={busy}
            loadingText="Submitting…"
            onClick={async () => {
              const reference = await dialog.prompt({
                title: "Mark application as submitted",
                message: "Only do this once the form has been submitted on the application platform. Partners can't be changed afterwards.",
                label: "Application reference / form ID (optional)",
                placeholder: "e.g. KA152-YOU-000123",
                defaultValue: project.application_reference ?? "",
                confirmLabel: "Mark as submitted",
              });
              if (reference === null) return;
              transition({ action: "submit", application_reference: reference });
            }}
          >
            Mark as submitted
          </Button>
          {blockers.length > 0 && <span className="muted text-xs">Still needed: {blockers.join(" and ")}.</span>}
        </div>
      )}
      {s === "submitted" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm">Got the National Agency's answer?</span>
          <Button
            className="px-3 py-1.5 text-xs"
            loading={busy}
            loadingText="Saving…"
            onClick={async () => {
              const grant = await dialog.prompt({
                title: "Application approved 🎉",
                message: "Record the National Agency's decision. The project can then open recruitment.",
                label: "Awarded grant in euros (optional)",
                type: "number",
                placeholder: "e.g. 24500",
                confirmLabel: "Save decision",
              });
              if (grant === null) return;
              transition({ action: "approve", grant_amount: grant.replace(/[^\d]/g, "") || null });
            }}
          >
            Approved
          </Button>
          <Button
            variant="danger"
            className="px-3 py-1.5 text-xs"
            disabled={busy}
            onClick={async () => {
              const note = await dialog.prompt({
                title: "Application rejected",
                message: "Most applications are — keep the feedback so the next round is stronger.",
                label: "Evaluator feedback or score (optional)",
                placeholder: "e.g. Score 58/100 — dissemination plan too vague…",
                multiline: true,
                confirmLabel: "Save decision",
                danger: true,
              });
              if (note === null) return;
              transition({ action: "reject", decision_note: note });
            }}
          >
            Rejected
          </Button>
          <Button
            variant="secondary"
            className="ml-auto px-3 py-1.5 text-xs"
            disabled={busy}
            onClick={() => transition({ action: "reopen" })}
          >
            Back to preparation
          </Button>
        </div>
      )}
      {s === "rejected" && (
        <Button variant="secondary" loading={busy} loadingText="Reopening…" onClick={() => transition({ action: "reopen" })}>
          Prepare a resubmission
        </Button>
      )}
      {error && <p className="error mt-2 text-xs">{error}</p>}
    </div>
  );
}

// ── Panel ────────────────────────────────────────────────────────

export default function ApplicationPanel({ project, onChange }: { project: ProjectDetail; onChange: () => void }) {
  const s = project.funding_status;
  // Funded projects keep a compact record; pre-funding ones get the full workspace.
  if (s === "approved" && !project.submitted_at && project.partners.length === 0) return null;

  const deadlineDays = s === "preparing" && project.submission_deadline ? daysUntil(project.submission_deadline) : null;

  return (
    <div className="card mb-4">
      <div className="row mb-4 items-start">
        <div>
          <h2 className="m-0">Grant application</h2>
          <p className="muted mt-1 mb-0 text-sm">
            {s === "preparing" && "Build the consortium, complete the paperwork, then submit on the application platform."}
            {s === "submitted" && "Submitted — waiting for the National Agency's decision."}
            {s === "approved" && (
              <>Approved{project.grant_amount != null && <> with a grant of <strong>{formatEuros(project.grant_amount)}</strong></>}.</>
            )}
            {s === "rejected" && "This application was not funded."}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          {deadlineDays != null && (
            <span className={deadlineDays <= 7 ? "badge urgent" : "badge pending"}>
              {deadlineDays < 0 ? "Deadline passed" : deadlineDays === 0 ? "Due today" : `${deadlineDays} days to deadline`}
            </span>
          )}
          {project.application_url && (
            <a href={project.application_url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium">
              Open application form ↗
            </a>
          )}
          {project.application_reference && (
            <span className="muted font-mono text-xs">{project.application_reference}</span>
          )}
        </div>
      </div>

      <StageTracker project={project} />

      {project.decision_note && (
        <div className={`mt-4 rounded-md p-3 text-sm ${s === "rejected" ? "bg-red-50 text-red-900" : "bg-gray-50"}`}>
          <p className="mt-0 mb-1 text-xs font-semibold tracking-wide uppercase">
            {s === "preparing" ? "Feedback from the last round" : "Evaluator feedback"}
          </p>
          <p className="m-0 whitespace-pre-line">{project.decision_note}</p>
        </div>
      )}

      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <Checklist project={project} onChange={onChange} />
        <Consortium project={project} onChange={onChange} />
      </div>

      <FundingActions project={project} onChange={onChange} />
    </div>
  );
}
