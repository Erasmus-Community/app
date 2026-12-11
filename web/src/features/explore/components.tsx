import React, { useState } from "react";
import { Link } from "react-router-dom";
import { flag, initials } from "../upcoming/utils";
import { ACCREDITATIONS, CEFR_LABEL, CEFR_LEVELS, type CefrLevel, languageLabel } from "./data/reference";
import type { MockOrganization } from "./data/organizations";

export function MockBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span className="rounded bg-amber-400 px-1.5 py-0.5 font-bold text-white">MOCK</span>
      <span>
        {children ?? "Concept screen with fictional data — nothing here is saved or sent."}{" "}
        <Link to="/app/explore" className="font-semibold underline">All concept screens</Link>
      </span>
    </div>
  );
}

export function Avatar({
  name,
  color,
  size = 40,
  ring,
}: {
  name: string;
  color: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${ring ? "ring-4 ring-white" : ""}`}
      style={{ background: color, width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
    >
      {initials(name)}
    </span>
  );
}

export function OrgLogo({ org, size = 48 }: { org: Pick<MockOrganization, "name" | "color">; size?: number }) {
  const letters = org.name
    .replace(/(e\.V\.|ry|MTÜ|APS|CLG)$/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold text-white shadow-sm"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, ${org.color}, ${org.color}cc)`,
      }}
    >
      {letters || org.name[0]}
    </span>
  );
}

export const Flag = ({ cc, className = "" }: { cc: string; className?: string }) => (
  <span className={className} aria-hidden>{flag(cc)}</span>
);

export function Chip({
  children,
  tone = "gray",
  title,
  className = "",
}: {
  children: React.ReactNode;
  tone?: "gray" | "blue" | "green" | "amber" | "purple" | "red" | "yellow";
  title?: string;
  className?: string;
}) {
  const tones: Record<string, string> = {
    gray: "bg-gray-100 text-gray-700",
    blue: "bg-blue-50 text-eu-blue",
    green: "bg-green-50 text-green-700",
    amber: "bg-amber-50 text-amber-800",
    purple: "bg-purple-50 text-purple-700",
    red: "bg-red-50 text-red-700",
    yellow: "bg-eu-yellow/40 text-gray-900",
  };
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function AccreditationBadges({ keys, compact }: { keys: string[]; compact?: boolean }) {
  if (keys.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {keys.map((k) => {
        const a = ACCREDITATIONS.find((x) => x.key === k);
        if (!a) return null;
        return (
          <Chip key={k} tone={a.tone} title={`${a.label}: ${a.description}`}>
            {a.tone === "green" ? "💛" : "🏅"} {compact ? a.short : a.label}
          </Chip>
        );
      })}
    </span>
  );
}

export function StatTile({
  value,
  label,
  icon,
  tone = "blue",
}: {
  value: React.ReactNode;
  label: string;
  icon?: string;
  tone?: "blue" | "green" | "amber";
}) {
  const color = tone === "green" ? "text-green-700" : tone === "amber" ? "text-amber-700" : "text-eu-blue";
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2.5">
      <div className={`flex items-center gap-1.5 text-xl leading-tight font-bold ${color}`}>
        {icon && <span className="text-base">{icon}</span>}
        {value}
      </div>
      <div className="text-[11px] text-gray-500">{label}</div>
    </div>
  );
}

export function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold tracking-wide text-gray-500 uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stars({ value, size = "text-sm" }: { value: number; size?: string }) {
  return (
    <span className={`${size} tracking-tight text-amber-400`} aria-label={`${value.toFixed(1)} out of 5`}>
      {"★★★★★".slice(0, Math.round(value))}
      <span className="text-gray-300">{"★★★★★".slice(Math.round(value))}</span>
    </span>
  );
}

export function LanguageBar({ code, level }: { code: string; level: CefrLevel }) {
  const idx = CEFR_LEVELS.indexOf(level);
  return (
    <div className="flex items-center gap-3 py-1">
      <span className="w-24 shrink-0 text-sm font-medium text-gray-800">{languageLabel(code)}</span>
      <div className="flex flex-1 gap-0.5" title={CEFR_LABEL[level]}>
        {CEFR_LEVELS.slice(0, 6).map((l, i) => (
          <span
            key={l}
            className={`h-2 flex-1 rounded-sm ${i <= idx || level === "Native" ? "bg-eu-blue" : "bg-gray-200"}`}
          />
        ))}
      </div>
      <span className="w-14 shrink-0 text-right text-xs font-semibold text-gray-600">{level}</span>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: [T, string, number?][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-gray-200">
      {tabs.map(([key, label, count]) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={`-mb-px cursor-pointer border-0 border-b-2 bg-transparent px-4 py-2 text-sm font-medium whitespace-nowrap ${
            value === key ? "border-eu-blue text-eu-blue" : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          {label}
          {count != null && <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 text-[11px] text-gray-600">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(value).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      title="Copy"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 py-0.5 font-mono text-xs text-gray-700 hover:border-eu-blue"
    >
      <span className="font-sans text-[10px] font-semibold text-gray-400 uppercase">{label}</span>
      {value}
      <span className="text-gray-400">{copied ? "✓" : "⧉"}</span>
    </button>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="my-4 text-center text-sm text-gray-400">{children}</p>;
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-gray-900 px-4 py-2 text-sm text-white shadow-lg">
      {message}
    </div>
  );
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const show = (m: string) => {
    setMessage(m);
    setTimeout(() => setMessage(null), 2200);
  };
  return { message, show };
}
