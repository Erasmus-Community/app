import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import { EXPERTISES } from "../organization/constants";
import { Select, TextField } from "../../shared/ui";
import type { DirectoryParticipant } from "./types";

export default function ParticipantsDirectory() {
  const [participants, setParticipants] = useState<DirectoryParticipant[]>([]);
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [expertise, setExpertise] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (country) params.set("country", country);
      if (language.trim()) params.set("language", language.trim().toLowerCase());
      if (expertise) params.set("expertise", expertise);
      setParticipants(await apiClient.get<DirectoryParticipant[]>(`/api/v1/participants?${params.toString()}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, country, language, expertise]);

  useEffect(() => {
    const t = setTimeout(load, q || language ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q, language]);

  return (
    <div className="container wide">
      <h1>Find participants</h1>
      <p className="muted mt-1">
        Search the alumni network by name, location, language, or expertise —
        useful when you need participants for a project.
      </p>

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField label="Name" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…" className="flex-1" />
        <Select label="Country of residence" value={country} onChange={(e) => setCountry(e.target.value)} options={COUNTRIES} placeholder="All countries" />
        <TextField label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="e.g. english" />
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
      ) : participants.length === 0 ? (
        <div className="card text-center text-gray-400">
          <p className="my-6">No participants match your filters.</p>
        </div>
      ) : (
        <div className="card">
          <ul className="clean">
            {participants.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 border-b border-gray-100 py-2 last:border-0">
                <div className="min-w-0 flex-1">
                  <Link to={`/app/participants/${p.id}`} className="font-medium hover:underline">
                    {p.name}
                  </Link>
                  {p.is_me && <span className="badge ml-2">You</span>}
                  <span className="muted ml-2 text-xs">
                    {[p.current_city, countryName(p.current_country || "")].filter(Boolean).join(", ")}
                  </span>
                  {p.organization && (
                    <span className="muted ml-2 text-xs">
                      ·{" "}
                      <Link to={`/app/organizations/${p.organization.id}`} className="hover:underline">
                        {p.organization.name}
                      </Link>
                    </span>
                  )}
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {p.languages.map((l) => <span key={l} className="badge">{l}</span>)}
                    {p.expertises.map((x) => <span key={x} className="badge open">{x}</span>)}
                  </div>
                </div>
                <span className="muted text-xs">
                  {p.projects_count} project{p.projects_count !== 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
