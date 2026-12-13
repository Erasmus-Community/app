import React from "react";
import { Link } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import {
  areaLabel,
  audienceLabel,
  priorityBadgeClass,
  priorityLabel,
  statusBadgeClass,
  statusLabel,
} from "./constants";
import type { FeatureProposal } from "./types";

export function VoteButton({
  proposal,
  onToggle,
  busy,
}: {
  proposal: Pick<FeatureProposal, "votes_count" | "voted" | "can_vote">;
  onToggle?: () => void;
  busy?: boolean;
}) {
  const active = proposal.voted;
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!proposal.can_vote || !onToggle || busy}
      title={proposal.can_vote ? (active ? "Remove your organization's vote" : "Vote for this proposal") : "Only NGO owners can vote"}
      className={`flex w-14 shrink-0 cursor-pointer self-start flex-col items-center rounded-lg border px-2 py-1.5 text-sm transition disabled:cursor-default ${
        active
          ? "border-eu-blue bg-eu-blue text-white"
          : "border-gray-200 bg-white text-gray-700 hover:border-eu-blue"
      }`}
    >
      <span aria-hidden className="text-xs leading-none">▲</span>
      <span className="font-semibold">{proposal.votes_count}</span>
    </button>
  );
}

export function ProposalBadges({ proposal }: { proposal: Pick<FeatureProposal, "status" | "area" | "priority" | "audience"> }) {
  return (
    <div className="flex flex-wrap gap-1">
      <span className={statusBadgeClass(proposal.status)}>{statusLabel(proposal.status)}</span>
      <span className="badge">{areaLabel(proposal.area)}</span>
      <span className={priorityBadgeClass(proposal.priority)}>{priorityLabel(proposal.priority)}</span>
      <span className="badge">For {audienceLabel(proposal.audience)}</span>
    </div>
  );
}

export function ListSection({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  if (items.length === 0) return null;
  const List = ordered ? "ol" : "ul";
  return (
    <section className="mt-4">
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h3>
      <List className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5 text-sm`}>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </List>
    </section>
  );
}

export function TextSection({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <section className="mt-4">
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h3>
      <p className="my-0 whitespace-pre-line text-sm">{text}</p>
    </section>
  );
}

export function OrgByline({ proposal }: { proposal: Pick<FeatureProposal, "organization" | "author" | "created_at"> }) {
  return (
    <p className="muted my-1 text-xs">
      Proposed by{" "}
      <Link to={`/app/organizations/${proposal.organization.id}`} className="hover:underline">
        {proposal.organization.name}
      </Link>{" "}
      ({countryName(proposal.organization.country)}) · {proposal.author.name} ·{" "}
      {new Date(proposal.created_at).toLocaleDateString()}
    </p>
  );
}

/** Editable list of short lines (user stories, acceptance criteria). */
export function LineListEditor({
  label,
  hint,
  placeholder,
  items,
  onChange,
}: {
  label: string;
  hint?: string;
  placeholder: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const update = (i: number, value: string) => onChange(items.map((it, j) => (j === i ? value : it)));
  const remove = (i: number) => onChange(items.filter((_, j) => j !== i));
  const rows = items.length === 0 ? [""] : items;

  return (
    <fieldset>
      <legend>{label}</legend>
      {hint && <p className="muted mt-0 mb-2 text-xs">{hint}</p>}
      <div className="space-y-2">
        {rows.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={item}
              placeholder={placeholder}
              onChange={(e) => (items.length === 0 ? onChange([e.target.value]) : update(i, e.target.value))}
              className="flex-1"
              aria-label={`${label} ${i + 1}`}
            />
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => remove(i)}
                className="muted cursor-pointer border-0 bg-transparent px-1 text-sm hover:text-red-500"
                aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {items.length < 20 && (
        <button
          type="button"
          onClick={() => onChange([...rows, ""])}
          className="mt-2 cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-eu-blue hover:underline"
        >
          + Add another
        </button>
      )}
    </fieldset>
  );
}
