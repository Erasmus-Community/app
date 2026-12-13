import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { Button, FormError, FormStack, Select, TextArea, TextField } from "../../shared/ui";
import { PROPOSAL_AREAS, PROPOSAL_AUDIENCES, PROPOSAL_PRIORITIES } from "./constants";
import { LineListEditor, ListSection, ProposalBadges, TextSection } from "./components";
import type { FeatureProposal, ProposalForm } from "./types";

const EMPTY: ProposalForm = {
  title: "",
  area: "",
  audience: "ngos",
  priority: "important",
  problem: "",
  solution: "",
  user_stories: [],
  acceptance_criteria: [],
};

const formFrom = (p: FeatureProposal): ProposalForm => ({
  title: p.title,
  area: p.area,
  audience: p.audience,
  priority: p.priority,
  problem: p.problem,
  solution: p.solution,
  user_stories: p.user_stories,
  acceptance_criteria: p.acceptance_criteria,
});

const clean = (items: string[]) => items.map((s) => s.trim()).filter(Boolean);

/** Create (/app/proposals/new) or edit (/app/proposals/:id/edit) a proposal, with a live preview. */
export default function ProposalBuilder() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { me } = useAuth();
  const [form, setForm] = useState<ProposalForm>(EMPTY);
  const [loading, setLoading] = useState(!!id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    apiClient
      .get<FeatureProposal>(`/api/v1/feature_proposals/${id}`)
      .then((p) => {
        if (!p.can_edit) {
          navigate(`/app/proposals/${id}`, { replace: true });
          return;
        }
        setForm(formFrom(p));
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [id]);

  const set =
    (field: "title" | "area" | "audience" | "priority" | "problem" | "solution") =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const proposal = {
      ...form,
      user_stories: clean(form.user_stories),
      acceptance_criteria: clean(form.acceptance_criteria),
    };
    try {
      const saved = id
        ? await apiClient.patch<FeatureProposal>(`/api/v1/feature_proposals/${id}`, { proposal })
        : await apiClient.post<FeatureProposal>("/api/v1/feature_proposals", { proposal });
      navigate(`/app/proposals/${saved.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="container"><p className="muted">Loading…</p></div>;

  return (
    <div className="container wide">
      <p className="muted mb-1 text-sm">
        <Link to="/app/proposals" className="hover:underline">← Feature proposals</Link>
      </p>
      <h1 className="mt-0">{id ? "Edit proposal" : "Propose a feature"}</h1>
      <p className="muted -mt-2 mb-6">
        Describe the problem first, then how you'd solve it. Concrete user stories and "done when…" criteria help us
        build the right thing.
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card">
          <FormStack onSubmit={submit}>
            <TextField
              label="Title"
              value={form.title}
              onChange={set("title")}
              placeholder="e.g. Shared packing list for youth exchanges"
              maxLength={120}
              required
            />
            <div className="flex flex-wrap gap-3">
              <Select label="Area" value={form.area} onChange={set("area")} options={PROPOSAL_AREAS} required className="min-w-40 flex-1" />
              <Select label="Who benefits" value={form.audience} onChange={set("audience")} options={PROPOSAL_AUDIENCES} placeholder="" className="min-w-32 flex-1" />
              <Select label="Priority for you" value={form.priority} onChange={set("priority")} options={PROPOSAL_PRIORITIES} placeholder="" className="min-w-40 flex-1" />
            </div>
            <TextArea
              label="What problem are you facing?"
              value={form.problem}
              onChange={set("problem")}
              placeholder="What's hard or impossible today? Who runs into it, and how often?"
              rows={4}
              required
            />
            <TextArea
              label="Proposed solution"
              value={form.solution}
              onChange={set("solution")}
              placeholder="What should the platform do? Describe the screens or steps you imagine."
              rows={4}
              required
            />
            <LineListEditor
              label="User stories"
              hint="Optional. One per line: As a … I want … so that …"
              placeholder="As a host NGO I want … so that …"
              items={form.user_stories}
              onChange={(user_stories) => setForm((f) => ({ ...f, user_stories }))}
            />
            <LineListEditor
              label="Done when…"
              hint="Optional. Acceptance criteria we can check off."
              placeholder="Participants can see … on the project page"
              items={form.acceptance_criteria}
              onChange={(acceptance_criteria) => setForm((f) => ({ ...f, acceptance_criteria }))}
            />
            <FormError error={error} />
            <div className="flex gap-2">
              <Button type="submit" loading={submitting} loadingText={id ? "Saving…" : "Submitting…"}>
                {id ? "Save changes" : "Submit proposal"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => navigate(id ? `/app/proposals/${id}` : "/app/proposals")}>
                Cancel
              </Button>
            </div>
          </FormStack>
        </div>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <p className="muted mt-0 mb-2 text-xs font-semibold uppercase tracking-wide">Preview</p>
          <div className="card border border-dashed border-gray-300">
            <h2 className="mt-0 mb-1">{form.title || <span className="text-gray-300">Your proposal title</span>}</h2>
            <p className="muted my-1 text-xs">Proposed by {me?.organization?.name ?? "your organization"}</p>
            {form.area && (
              <ProposalBadges proposal={{ status: "submitted", area: form.area, priority: form.priority, audience: form.audience }} />
            )}
            <TextSection title="Problem" text={form.problem} />
            <TextSection title="Proposed solution" text={form.solution} />
            <ListSection title="User stories" items={clean(form.user_stories)} />
            <ListSection title="Done when" items={clean(form.acceptance_criteria)} ordered />
            {!form.problem && !form.solution && (
              <p className="mt-4 text-sm text-gray-300">Start filling the form to see your proposal take shape.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
