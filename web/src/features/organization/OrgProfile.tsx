import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import {
  KEY_ACTIONS,
  PROJECT_TYPES,
  RECRUITMENT_STATUSES,
  projectTypeLabel,
  recruitmentBadgeClass,
  recruitmentLabel,
} from "./constants";
import {
  TextField,
  TextArea,
  Select,
  Button,
  FormError,
  FormStack,
} from "../../shared/ui";
import type {
  OrgProfileResponse,
  Project,
  CreateProjectForm,
  ProjectApplication,
  ViewerPartnership,
} from "./types";

// ── Project form (create + edit) ─────────────────────────────────

const EMPTY_FORM: CreateProjectForm = {
  title: "",
  project_type: "",
  key_action: "",
  venue_country: "",
  starts_on: "",
  ends_on: "",
  description: "",
  recruitment_status: "closed",
  spots: "",
};

const formFromProject = (p: Project): CreateProjectForm => ({
  title: p.title,
  project_type: p.project_type,
  key_action: p.key_action,
  venue_country: p.venue_country ?? "",
  starts_on: p.starts_on ?? "",
  ends_on: p.ends_on ?? "",
  description: p.description ?? "",
  recruitment_status: p.recruitment_status,
  spots: p.spots != null ? String(p.spots) : "",
});

function ProjectForm({
  initial,
  submitLabel,
  submittingLabel,
  onSubmit,
  onCancel,
}: {
  initial: CreateProjectForm;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (form: CreateProjectForm) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CreateProjectForm>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof CreateProjectForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const recruiting = form.recruitment_status === "open" || form.recruitment_status === "urgent";

  return (
    <FormStack onSubmit={submit}>
      <TextField label="Project title" value={form.title} onChange={set("title")} required />
      <div className="flex gap-3">
        <Select
          label="Project type"
          value={form.project_type}
          onChange={set("project_type")}
          options={PROJECT_TYPES}
          required
          className="flex-1"
        />
        <Select
          label="Key action"
          value={form.key_action}
          onChange={set("key_action")}
          options={KEY_ACTIONS.map((k) => [k, k] as [string, string])}
          required
          className="flex-1"
        />
      </div>
      <div className="flex gap-3">
        <Select
          label="Venue country"
          value={form.venue_country}
          onChange={set("venue_country")}
          options={COUNTRIES}
          className="flex-1"
        />
        <TextField label="Start date" type="date" value={form.starts_on} onChange={set("starts_on")} className="flex-1" />
        <TextField label="End date" type="date" value={form.ends_on} onChange={set("ends_on")} className="flex-1" />
      </div>
      <div className="flex gap-3">
        <Select
          label="Recruitment"
          value={form.recruitment_status}
          onChange={set("recruitment_status")}
          options={RECRUITMENT_STATUSES}
          placeholder=""
          className="flex-1"
        />
        {recruiting && (
          <TextField
            label="Open spots (optional)"
            type="number"
            min={1}
            value={form.spots}
            onChange={set("spots")}
            placeholder="e.g. 6"
            className="flex-1"
          />
        )}
      </div>
      <TextArea
        label="Description (optional)"
        value={form.description}
        onChange={set("description")}
        placeholder="Short description of the project objectives and activities…"
      />
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" loading={submitting} loadingText={submittingLabel}>
          {submitLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </FormStack>
  );
}

const projectPayload = (form: CreateProjectForm) => ({
  ...form,
  spots: form.spots === "" ? null : Number(form.spots),
});

function CreateProjectPanel({
  organizationId,
  onCreated,
}: {
  organizationId: number;
  onCreated: (project: Project) => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return <Button onClick={() => setOpen(true)}>+ New project</Button>;
  }

  return (
    <div className="card mb-4 border border-eu-blue/20">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="m-0">New Erasmus+ project</h3>
      </div>
      <ProjectForm
        initial={EMPTY_FORM}
        submitLabel="Create project"
        submittingLabel="Creating…"
        onCancel={() => setOpen(false)}
        onSubmit={async (form) => {
          const created = await apiClient.post<Project>(
            `/api/v1/organizations/${organizationId}/projects`,
            { project: projectPayload(form) },
          );
          onCreated(created);
          setOpen(false);
        }}
      />
    </div>
  );
}

// ── Applications panel (owner only) ──────────────────────────────

function ApplicationsPanel({
  project,
  onReviewed,
}: {
  project: Project;
  onReviewed: () => void;
}) {
  const [applications, setApplications] = useState<ProjectApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setApplications(await apiClient.get<ProjectApplication[]>(`/api/v1/projects/${project.id}/applications`));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => { load(); }, [project.id]);

  const review = async (id: number, action: "accept" | "decline") => {
    setError(null);
    try {
      await apiClient.patch(`/api/v1/applications/${id}/${action}`);
      await load();
      onReviewed(); // refresh the page so participants / spots update
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (error) return <p className="error text-xs">{error}</p>;
  if (!applications) return <p className="muted text-xs">Loading applications…</p>;

  const pending = applications.filter((a) => a.status === "pending");
  const reviewed = applications.filter((a) => a.status !== "pending");

  if (applications.length === 0) {
    return <p className="muted text-xs">No applications yet.</p>;
  }

  return (
    <div className="mt-2 rounded border border-gray-100 bg-gray-50 p-3">
      <p className="my-0 text-xs font-semibold">Applications</p>
      <ul className="clean mt-1">
        {pending.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-1.5 text-sm last:border-0">
            <div className="min-w-0 flex-1">
              <Link to={`/app/participants/${a.user.id}`} className="font-medium hover:underline">{a.user.name}</Link>
              <span className="muted ml-2 text-xs">
                {[a.user.current_city, countryName(a.user.current_country || "")].filter(Boolean).join(", ")}
              </span>
              <span className="ml-1">
                {a.user.languages.map((l) => <span key={l} className="badge ml-1">{l}</span>)}
              </span>
              {a.message && <p className="muted my-0.5 text-xs italic">“{a.message}”</p>}
            </div>
            <Button className="px-3 py-1 text-xs" onClick={() => review(a.id, "accept")}>Accept</Button>
            <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => review(a.id, "decline")}>Decline</Button>
          </li>
        ))}
        {reviewed.map((a) => (
          <li key={a.id} className="flex items-center gap-2 py-1 text-xs text-gray-500">
            {a.user.name}
            <span className={a.status === "accepted" ? "badge open" : "badge"}>{a.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Participant list ─────────────────────────────────────────────

function ParticipantList({ project }: { project: Project }) {
  const [expanded, setExpanded] = useState(false);
  const participants = project.participants;

  if (!participants) {
    return (
      <p className="muted text-xs">
        {project.participants_count} participant{project.participants_count !== 1 ? "s" : ""}
      </p>
    );
  }
  if (participants.length === 0) {
    return <p className="muted text-xs">No participants yet.</p>;
  }

  return (
    <div>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="muted cursor-pointer border-0 bg-transparent p-0 text-xs hover:text-gray-700"
      >
        {expanded ? "▾" : "▸"} {participants.length} participant{participants.length !== 1 ? "s" : ""}
      </button>
      {expanded && (
        <ul className="clean mt-2 space-y-1">
          {participants.map((p) => (
            <li key={p.id} className="flex items-baseline gap-2 text-sm">
              <Link to={`/app/participants/${p.id}`} className="font-medium hover:underline">
                {p.name}
              </Link>
              <span className="muted text-xs">{p.email}</span>
              {(p.current_city || p.current_country) && (
                <span className="muted text-xs">
                  · {[p.current_city, countryName(p.current_country || "")].filter(Boolean).join(", ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Project card ─────────────────────────────────────────────────

function ProjectCard({
  project,
  isOwner,
  onUpdated,
  onDeleted,
  onRefresh,
}: {
  project: Project;
  isOwner: boolean;
  onUpdated: (project: Project) => void;
  onDeleted: (id: number) => void;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [showApplications, setShowApplications] = useState(false);

  const remove = async () => {
    if (!window.confirm(`Delete project “${project.title}”? This cannot be undone.`)) return;
    await apiClient.delete(`/api/v1/projects/${project.id}`);
    onDeleted(project.id);
  };

  if (editing) {
    return (
      <div className="card border border-eu-blue/20">
        <h3 className="mt-0">Edit project</h3>
        <ProjectForm
          initial={formFromProject(project)}
          submitLabel="Save changes"
          submittingLabel="Saving…"
          onCancel={() => setEditing(false)}
          onSubmit={async (form) => {
            const updated = await apiClient.patch<Project>(
              `/api/v1/projects/${project.id}`,
              { project: projectPayload(form) },
            );
            onUpdated(updated);
            setEditing(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className="card">
      <div className="row mb-1">
        <div>
          <strong>{project.title}</strong>
          <span className="badge ml-2">{project.key_action}</span>
          <span className="badge ml-1">{projectTypeLabel(project.project_type)}</span>
          {project.recruitment_status !== "closed" && (
            <span className={`${recruitmentBadgeClass(project.recruitment_status)} ml-1`}>
              {recruitmentLabel(project.recruitment_status)}
              {project.spots_left != null && (project.recruitment_status === "open" || project.recruitment_status === "urgent")
                ? ` · ${project.spots_left} spot${project.spots_left !== 1 ? "s" : ""} left`
                : ""}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {project.venue_country && (
            <span className="muted text-sm">{countryName(project.venue_country)}</span>
          )}
          {isOwner && (
            <>
              <button
                onClick={() => setEditing(true)}
                className="muted cursor-pointer border-0 bg-transparent p-0 text-xs hover:text-gray-700"
              >
                Edit
              </button>
              <button
                onClick={remove}
                className="cursor-pointer border-0 bg-transparent p-0 text-xs text-red-400 hover:text-red-600"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>
      {(project.starts_on || project.ends_on) && (
        <p className="muted my-1 text-xs">
          {[project.starts_on, project.ends_on].filter(Boolean).join(" → ")}
        </p>
      )}
      {project.description && <p className="my-2 text-sm">{project.description}</p>}
      <ParticipantList project={project} />
      {isOwner && (
        <button
          onClick={() => setShowApplications((v) => !v)}
          className="mt-2 cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-eu-blue hover:underline"
        >
          {showApplications ? "Hide applications" : "Review applications"}
        </button>
      )}
      {isOwner && showApplications && (
        <ApplicationsPanel project={project} onReviewed={onRefresh} />
      )}
    </div>
  );
}

// ── Partnership actions in the header ────────────────────────────

function PartnershipActions({
  orgName,
  partnership,
  canRequest,
  onRequest,
  onAccept,
}: {
  orgName: string;
  partnership: ViewerPartnership | null;
  canRequest: boolean;
  onRequest: (message?: string) => Promise<void>;
  onAccept: (id: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  if (partnership?.status === "accepted") {
    return <span className="badge open">Partner organization</span>;
  }
  if (partnership?.status === "pending" && partnership.direction === "outgoing") {
    return <span className="badge pending">Partnership requested</span>;
  }
  if (partnership?.status === "pending" && partnership.direction === "incoming") {
    return (
      <Button
        className="px-3 py-1 text-xs"
        loading={busy}
        loadingText="Accepting…"
        onClick={() => run(() => onAccept(partnership.id))}
      >
        Accept partnership request
      </Button>
    );
  }
  if (canRequest) {
    return (
      <Button
        className="px-3 py-1 text-xs"
        loading={busy}
        loadingText="Sending…"
        onClick={() => {
          const message = window.prompt(`Add a short message to ${orgName} (optional):`) ?? undefined;
          run(() => onRequest(message));
        }}
      >
        Request partnership
      </Button>
    );
  }
  return null;
}

// ── Main page ────────────────────────────────────────────────────

export default function OrgProfile() {
  const { id } = useParams<{ id: string }>();
  const { me } = useAuth();
  const [data, setData] = useState<OrgProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    if (!id) return;
    apiClient
      .get<OrgProfileResponse>(`/api/v1/organizations/${id}`)
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    load();
  }, [id]);

  if (loading) return <div className="container"><p className="muted">Loading…</p></div>;
  if (error) return <div className="container"><p className="error">{error}</p></div>;
  if (!data) return null;

  const { organization: org, viewer_role, viewer_partnership, can_request_partnership, projects } = data;
  const isOwner = viewer_role === "owner";
  const isPartner = viewer_partnership?.status === "accepted";

  const handleProjectCreated = (project: Project) => {
    setData((d) => (d ? { ...d, projects: [project, ...d.projects] } : d));
  };
  const handleProjectUpdated = (project: Project) => {
    setData((d) =>
      d ? { ...d, projects: d.projects.map((p) => (p.id === project.id ? { ...p, ...project } : p)) } : d,
    );
  };
  const handleProjectDeleted = (projectId: number) => {
    setData((d) => (d ? { ...d, projects: d.projects.filter((p) => p.id !== projectId) } : d));
  };

  const requestPartnership = async (message?: string) => {
    await apiClient.post("/api/v1/partnerships", { organization_id: org.id, message });
    load();
  };
  const acceptPartnership = async (partnershipId: number) => {
    await apiClient.patch(`/api/v1/partnerships/${partnershipId}/accept`);
    load();
  };

  return (
    <div className="container wide">
      {/* Org header */}
      <div className="card mb-6">
        <div className="row mb-2">
          <div>
            <h1 className="mb-0">{org.name}</h1>
            <p className="muted mt-1 mb-0">
              {countryName(org.country)}
              {org.website && (
                <>
                  {" · "}
                  <a href={org.website} target="_blank" rel="noopener noreferrer">
                    {org.website.replace(/^https?:\/\//, "")}
                  </a>
                </>
              )}
            </p>
          </div>
          <div className="flex items-start gap-2">
            <span className={`badge ${org.status === "approved" ? "open" : org.status === "rejected" ? "urgent" : "pending"}`}>
              {org.status}
            </span>
            {isOwner && <span className="badge open">Owner</span>}
            {me && !isOwner && (
              <PartnershipActions
                orgName={org.name}
                partnership={viewer_partnership}
                canRequest={can_request_partnership}
                onRequest={requestPartnership}
                onAccept={acceptPartnership}
              />
            )}
            <Link
              to={`/app/organizations/${org.id}/heatmap`}
              className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              Participant origins map →
            </Link>
          </div>
        </div>

        {org.description && <p className="mt-2 text-sm">{org.description}</p>}

        <div className="mt-3 flex flex-wrap gap-1">
          {org.key_actions.map((ka) => (
            <span key={ka} className="badge">{ka}</span>
          ))}
          {org.expertises.map((ex) => (
            <span key={ex} className="badge">{ex}</span>
          ))}
        </div>

        {/* Contact info — visible to members and accepted partners */}
        {(viewer_role || isPartner) && org.oid && (
          <p className="muted mt-3 text-sm">OID: <span className="font-mono">{org.oid}</span></p>
        )}
      </div>

      {/* Projects section */}
      <div className="row mb-4">
        <h2 className="m-0">Projects</h2>
        {isOwner && (
          <CreateProjectPanel organizationId={org.id} onCreated={handleProjectCreated} />
        )}
      </div>

      {projects.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No projects yet.{isOwner ? " Create your first one above." : ""}</p>
        </div>
      ) : (
        <div className="space-y-0">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              isOwner={isOwner}
              onUpdated={handleProjectUpdated}
              onDeleted={handleProjectDeleted}
              onRefresh={load}
            />
          ))}
        </div>
      )}
    </div>
  );
}
