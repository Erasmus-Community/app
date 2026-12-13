import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { Select, TextField } from "../../shared/ui";
import { PROPOSAL_AREAS, PROPOSAL_STATUSES } from "./constants";
import { OrgByline, ProposalBadges, VoteButton } from "./components";
import type { FeatureProposal } from "./types";

type Scope = "all" | "mine";

export default function ProposalsPage() {
  const { me } = useAuth();
  const [proposals, setProposals] = useState<FeatureProposal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("top");
  const [scope, setScope] = useState<Scope>("all");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ sort });
    if (q) params.set("q", q);
    if (area) params.set("area", area);
    if (status) params.set("status", status);
    if (scope === "mine") params.set("mine", "true");
    const t = setTimeout(() => {
      apiClient
        .get<FeatureProposal[]>(`/api/v1/feature_proposals?${params.toString()}`)
        .then((data) => {
          setProposals(data);
          setError(null);
        })
        .catch((err) => setError((err as Error).message));
    }, 200);
    return () => clearTimeout(t);
  }, [q, area, status, sort, scope]);

  const toggleVote = async (p: FeatureProposal) => {
    setBusyId(p.id);
    try {
      const path = `/api/v1/feature_proposals/${p.id}/vote`;
      const updated = p.voted
        ? await apiClient.delete<FeatureProposal>(path)
        : await apiClient.post<FeatureProposal>(path);
      setProposals((list) => list?.map((x) => (x.id === updated.id ? updated : x)) ?? list);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const canPropose = !!me?.user.is_owner && me.organization?.status === "approved";

  return (
    <div className="container wide">
      <div className="row mb-2">
        <div>
          <h1 className="mb-0">Feature proposals</h1>
          <p className="muted mt-1 mb-0">
            Tell us what the platform should do next. Each NGO gets one vote per proposal.
          </p>
        </div>
        {canPropose && (
          <Link to="/app/proposals/new" className="btn">
            + New proposal
          </Link>
        )}
      </div>

      <div className="tabs my-4 flex gap-4 border-b border-gray-200 text-sm">
        {(["all", "mine"] as Scope[])
          .filter((s) => s === "all" || canPropose)
          .map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`-mb-px cursor-pointer border-0 border-b-2 bg-transparent px-1 pb-2 ${
                scope === s ? "border-eu-blue font-semibold text-eu-blue" : "border-transparent text-gray-500"
              }`}
            >
              {s === "all" ? "All proposals" : "My organization's"}
            </button>
          ))}
      </div>

      <div className="filters card mb-4 flex flex-wrap items-end gap-3">
        <TextField label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or problem…" className="min-w-48 flex-1" />
        <Select label="Area" value={area} onChange={(e) => setArea(e.target.value)} options={PROPOSAL_AREAS} placeholder="All areas" />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={PROPOSAL_STATUSES} placeholder="Any status" />
        <Select
          label="Sort"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[["top", "Most voted"], ["new", "Newest"]]}
          placeholder=""
        />
      </div>

      {error && <p className="error">{error}</p>}
      {!proposals && !error && <p className="muted">Loading…</p>}
      {proposals && proposals.length === 0 && (
        <div className="card text-center text-gray-400">
          <p className="my-6">
            No proposals match.{canPropose ? " Be the first to propose one." : ""}
          </p>
        </div>
      )}
      {proposals && proposals.length > 0 && (
        <ul className="clean space-y-3">
          {proposals.map((p) => (
            <li key={p.id} className="card flex gap-4">
              <VoteButton proposal={p} busy={busyId === p.id} onToggle={() => toggleVote(p)} />
              <div className="min-w-0 flex-1">
                <Link to={`/app/proposals/${p.id}`} className="font-semibold hover:underline">
                  {p.title}
                </Link>
                {p.is_mine && <span className="badge open ml-2">Yours</span>}
                <OrgByline proposal={p} />
                <p className="my-2 line-clamp-2 text-sm text-gray-700">{p.problem}</p>
                <ProposalBadges proposal={p} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
