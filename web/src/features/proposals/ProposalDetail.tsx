import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { Button, FormError, Select, TextArea, useDialog } from "../../shared/ui";
import { PROPOSAL_STATUSES } from "./constants";
import { ListSection, OrgByline, ProposalBadges, TextSection, VoteButton } from "./components";
import type { FeatureProposal } from "./types";

function AdminTriage({ proposal, onSaved }: { proposal: FeatureProposal; onSaved: (p: FeatureProposal) => void }) {
  const [status, setStatus] = useState<string>(proposal.status);
  const [note, setNote] = useState(proposal.admin_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await apiClient.patch<FeatureProposal>(`/api/v1/feature_proposals/${proposal.id}`, {
          proposal: { status, admin_note: note },
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card mt-4 border border-eu-blue/20">
      <h3 className="mt-0">Admin triage</h3>
      <div className="flex flex-col gap-3">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={PROPOSAL_STATUSES} placeholder="" />
        <TextArea
          label="Note to the NGOs (visible to everyone)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why it's planned/declined, target release, follow-up questions…"
          rows={3}
        />
        <FormError error={error} />
        <div>
          <Button onClick={save} loading={saving} loadingText="Saving…">Save</Button>
        </div>
      </div>
    </div>
  );
}

export default function ProposalDetail() {
  const { id } = useParams<{ id: string }>();
  const dialog = useDialog();
  const navigate = useNavigate();
  const { me } = useAuth();
  const [proposal, setProposal] = useState<FeatureProposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient
      .get<FeatureProposal>(`/api/v1/feature_proposals/${id}`)
      .then(setProposal)
      .catch((err) => setError((err as Error).message));
  }, [id]);

  if (error && !proposal) return <div className="container"><p className="error">{error}</p></div>;
  if (!proposal) return <div className="container"><p className="muted">Loading…</p></div>;

  const toggleVote = async () => {
    setBusy(true);
    try {
      const path = `/api/v1/feature_proposals/${proposal.id}/vote`;
      setProposal(proposal.voted ? await apiClient.delete<FeatureProposal>(path) : await apiClient.post<FeatureProposal>(path));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    const ok = await dialog.confirm({
      title: "Withdraw proposal?",
      message: <>“{proposal.title}” and all its votes will be deleted. This cannot be undone.</>,
      confirmLabel: "Withdraw",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/api/v1/feature_proposals/${proposal.id}`);
      navigate("/app/proposals");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="container">
      <p className="muted mb-1 text-sm">
        <Link to="/app/proposals" className="hover:underline">← Feature proposals</Link>
      </p>
      <div className="card">
        <div className="flex gap-4">
          <VoteButton proposal={proposal} busy={busy} onToggle={toggleVote} />
          <div className="min-w-0 flex-1">
            <div className="row">
              <h1 className="my-0 text-2xl">{proposal.title}</h1>
              {proposal.can_edit && (
                <div className="flex shrink-0 gap-3 text-xs">
                  <Link to={`/app/proposals/${proposal.id}/edit`} className="muted hover:text-gray-700">Edit</Link>
                  <button type="button" onClick={withdraw} className="cursor-pointer border-0 bg-transparent p-0 text-red-400 hover:text-red-600">
                    {proposal.is_mine ? "Withdraw" : "Delete"}
                  </button>
                </div>
              )}
            </div>
            <OrgByline proposal={proposal} />
            <ProposalBadges proposal={proposal} />
          </div>
        </div>

        {proposal.admin_note && (
          <div className="mt-4 rounded border border-blue-100 bg-blue-50 p-3 text-sm">
            <strong className="text-eu-blue">Platform team:</strong>{" "}
            <span className="whitespace-pre-line">{proposal.admin_note}</span>
          </div>
        )}

        <TextSection title="Problem" text={proposal.problem} />
        <TextSection title="Proposed solution" text={proposal.solution} />
        <ListSection title="User stories" items={proposal.user_stories} />
        <ListSection title="Done when" items={proposal.acceptance_criteria} ordered />

        {proposal.is_mine && proposal.status === "submitted" && (
          <p className="muted mt-4 mb-0 text-xs">You can edit or withdraw this until the platform team starts reviewing it.</p>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      {me?.user.admin && <AdminTriage key={proposal.updated_at} proposal={proposal} onSaved={setProposal} />}
    </div>
  );
}
