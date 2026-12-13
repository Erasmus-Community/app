import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { Button, FormError } from "../../shared/ui";
import { Stars } from "./Landing";
import type { MeResponse } from "./types";

const highlights: [string, string][] = [
  ["Partners you can trust", "A reviewed directory of Erasmus+ NGOs across Europe."],
  ["Open calls that fill", "Urgent vacancies jump to the top of the board."],
  ["Alumni on the map", "See where your participants are now."],
];

function Check() {
  return (
    <svg className="mt-0.5 h-5 w-5 shrink-0 text-eu-yellow" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.86-9.86a.75.75 0 0 0-1.22-.88l-3.4 4.7-1.8-1.8a.75.75 0 1 0-1.06 1.06l2.42 2.42a.75.75 0 0 0 1.14-.09l3.92-5.41Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { setMe } = useAuth();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const me = await apiClient.post<MeResponse>("/api/v1/session", {
        email,
        password,
      });
      setMe(me);
      navigate(
        me.organization?.status === "approved"
          ? "/app/alumni-map"
          : "/app/waitlist",
      );
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <aside className="relative overflow-hidden bg-linear-to-br from-eu-blue-dark via-eu-blue to-blue-500 px-8 py-10 text-white lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute -top-20 -right-20 h-[28rem] w-[28rem] text-eu-yellow/20">
          <Stars />
        </div>
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-white/5" />

        <div className="relative flex h-full flex-col">
          <Link to="/" className="text-lg font-bold text-white no-underline hover:text-white">
            Erasmus+ NGO Hub
          </Link>

          <div className="mt-10 lg:mt-auto">
            <h1 className="m-0 max-w-md text-3xl leading-tight font-extrabold sm:text-4xl">
              Welcome back to your
              <span className="text-eu-yellow"> Erasmus+ network</span>
            </h1>
            <ul className="mt-8 hidden max-w-md space-y-4 p-0 lg:block">
              {highlights.map(([title, text]) => (
                <li key={title} className="flex list-none gap-3">
                  <Check />
                  <div>
                    <p className="m-0 font-semibold">{title}</p>
                    <p className="m-0 text-sm text-blue-100">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-auto hidden pt-10 text-xs text-blue-200 lg:block">
            Built for youth workers, trainers and the NGOs behind every mobility.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <h2 className="mt-0 mb-1 text-2xl font-bold text-gray-900">Log in</h2>
          <p className="muted mt-0 mb-8 text-sm">
            Use the email you registered with.
          </p>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@organization.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="py-2.5"
                required
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="login-password">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="py-2.5 pr-16"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 cursor-pointer rounded border-0 bg-transparent px-2 py-1 text-xs font-medium text-gray-500 hover:text-eu-blue"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <FormError error={error} />

            <Button type="submit" loading={submitting} loadingText="Logging in…" className="w-full py-2.5">
              Log in
            </Button>
          </form>

          <div className="mt-8 border-t border-gray-100 pt-6 text-center text-sm text-gray-500">
            New organization?{" "}
            <Link to="/register" className="font-semibold text-eu-blue hover:underline">
              Register here
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
