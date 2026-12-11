import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { countryName } from "../../shared/constants/countries";
import { projectTypeLabel } from "../organization/constants";
import type { ParticipantProfileData, ParticipantProject } from "./types";

// ── Avatar ───────────────────────────────────────────────────────

function Avatar({
  url,
  name,
  size = 80,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  if (url) {
    return (
      <img
        src={url}
        alt={name}
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size, minWidth: size }}
      />
    );
  }

  return (
    <div
      className="flex items-center justify-center rounded-full bg-eu-blue text-white font-semibold"
      style={{ width: size, height: size, minWidth: size, fontSize: size * 0.35 }}
    >
      {initials}
    </div>
  );
}

// ── Project card ──────────────────────────────────────────────────

function ProjectRow({ project }: { project: ParticipantProject }) {
  return (
    <div className="card mb-3 py-3">
      <div className="row items-start">
        <div className="flex-1">
          <p className="mb-0.5 font-semibold text-gray-900">{project.title}</p>
          <p className="muted text-sm">
            {project.organization.name}
            {project.venue_country && ` · ${countryName(project.venue_country)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="badge">{project.key_action}</span>
          <span className="muted text-xs">{projectTypeLabel(project.project_type)}</span>
          {project.starts_on && (
            <span className="muted text-xs">{project.starts_on.slice(0, 7)}</span>
          )}
        </div>
      </div>
      {project.description && (
        <p className="mt-2 text-sm text-gray-600">{project.description}</p>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────

export default function ParticipantProfile() {
  const { id } = useParams<{ id: string }>();
  const { me } = useAuth();
  const [data, setData] = useState<ParticipantProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiClient
      .get<ParticipantProfileData>(`/api/v1/participants/${id}`)
      .then(setData)
      .catch(() => setError("Profile not found."))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="container">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <p className="error">{error ?? "Profile not found."}</p>
      </div>
    );
  }

  const locationLine = [data.current_city, countryName(data.current_country ?? "")]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="container">
      {/* Header card */}
      <div className="card mb-6">
        <div className="row items-start gap-4">
          <Avatar url={data.avatar_url} name={data.name} size={80} />
          <div className="flex-1">
            <div className="row items-center gap-2 mb-1">
              <h1 className="m-0">{data.name}</h1>
              {data.is_me && <span className="badge open">You</span>}
            </div>
            {locationLine && (
              <p className="muted mt-0 mb-1 text-sm">📍 {locationLine}</p>
            )}
            {data.organization && (
              <p className="muted mt-0 mb-1 text-sm">
                🏢{" "}
                <Link to={`/app/organizations/${data.organization.id}`}>
                  {data.organization.name}
                </Link>
                {" · "}
                {countryName(data.organization.country)}
              </p>
            )}
            {data.bio && <p className="mt-2 text-sm text-gray-700">{data.bio}</p>}
          </div>
        </div>

        {/* Action links */}
        <div className="mt-4 flex flex-wrap gap-2">
          {data.has_location && (
            <Link
              to={`/app/participants/${data.id}/map`}
              className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              View journey map →
            </Link>
          )}
          {data.is_me && (
            <Link
              to="/app/account"
              className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              Edit your profile →
            </Link>
          )}
        </div>
      </div>

      {/* Projects */}
      <div className="row mb-4">
        <h2 className="m-0">
          Projects{" "}
          <span className="muted font-normal text-base">
            ({data.projects.length})
          </span>
        </h2>
      </div>

      {data.projects.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No projects yet.</p>
        </div>
      ) : (
        data.projects.map((p) => <ProjectRow key={p.id} project={p} />)
      )}
    </div>
  );
}
