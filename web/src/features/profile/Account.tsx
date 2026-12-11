import React, { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { TextField, Button, FormError } from "../../shared/ui";
import LocationForm from "./LocationForm";

// ── Avatar editor ────────────────────────────────────────────────

function AvatarSection({
  currentUrl,
  name,
  onUpdated,
}: {
  currentUrl?: string | null;
  name: string;
  onUpdated: (url: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const displayUrl = preview ?? currentUrl;
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }
    setPendingFile(file);
    setPreview(URL.createObjectURL(file));
    setError(null);
  };

  const upload = async () => {
    if (!pendingFile) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("avatar", pendingFile);
      const res = await fetch("/api/v1/me/update_profile", {
        method: "PATCH",
        body: form,
        credentials: "same-origin",
        headers: {
          "X-Requested-With": "fetch",
        },
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();
      onUpdated(data.user?.avatar_url ?? null);
      setPendingFile(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const cancelPreview = () => {
    setPendingFile(null);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const remove = async () => {
    setRemoving(true);
    setError(null);
    try {
      await apiClient.delete("/api/v1/me/avatar");
      onUpdated(null);
      setPreview(null);
      setPendingFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      {/* Avatar display */}
      <div
        className="flex items-center justify-center overflow-hidden rounded-full bg-eu-blue text-white font-semibold flex-shrink-0"
        style={{ width: 72, height: 72, fontSize: 26 }}
      >
        {displayUrl ? (
          <img
            src={displayUrl}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          initials
        )}
      </div>

      <div className="flex flex-col gap-2">
        {pendingFile ? (
          <div className="flex gap-2">
            <Button onClick={upload} loading={uploading} loadingText="Uploading…">
              Save photo
            </Button>
            <Button variant="secondary" onClick={cancelPreview} disabled={uploading}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              {currentUrl ? "Change photo" : "Upload photo"}
            </Button>
            {currentUrl && (
              <Button variant="danger" onClick={remove} loading={removing} loadingText="Removing…">
                Remove
              </Button>
            )}
          </div>
        )}
        <p className="muted text-xs m-0">JPEG, PNG or WebP · max 5 MB</p>
        <FormError error={error} />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}

// ── Edit name ────────────────────────────────────────────────────

function EditNameSection({
  currentName,
  onSaved,
}: {
  currentName: string;
  onSaved: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/me/update_profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch",
        },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("Could not save name.");
      const data = await res.json();
      onSaved(data.user?.name ?? name);
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex items-center gap-3">
        <span className="text-gray-900">{currentName}</span>
        <button
          onClick={() => { setName(currentName); setEditing(true); }}
          className="text-xs text-blue-600 hover:underline cursor-pointer border-0 bg-transparent p-0"
        >
          Edit
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="flex items-end gap-2">
      <div className="flex-1">
        <TextField
          label=""
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          placeholder="Your name"
        />
      </div>
      <Button type="submit" loading={saving} loadingText="Saving…" disabled={!name.trim()}>
        Save
      </Button>
      <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
        Cancel
      </Button>
      <FormError error={error} />
    </form>
  );
}

// ── Change password ──────────────────────────────────────────────

function ChangePasswordSection() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ current_password: "", password: "", password_confirmation: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.password_confirmation) {
      setError("Passwords don't match.");
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiClient.patch("/api/v1/password", form);
      setSaved(true);
      setForm({ current_password: "", password: "", password_confirmation: "" });
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-sm text-blue-600 hover:underline cursor-pointer border-0 bg-transparent p-0"
      >
        Change password
      </button>
    );
  }

  return (
    <form onSubmit={save} className="mt-2 space-y-3 max-w-sm">
      <TextField
        label="Current password"
        type="password"
        value={form.current_password}
        onChange={set("current_password")}
        autoFocus
      />
      <TextField
        label="New password"
        type="password"
        value={form.password}
        onChange={set("password")}
        placeholder="At least 8 characters"
      />
      <TextField
        label="Confirm new password"
        type="password"
        value={form.password_confirmation}
        onChange={set("password_confirmation")}
      />
      <div className="flex items-center gap-3">
        <Button
          type="submit"
          loading={saving}
          loadingText="Saving…"
          disabled={!form.current_password || !form.password || !form.password_confirmation}
        >
          Update password
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
          Cancel
        </Button>
        {saved && <span className="text-sm text-green-600">Updated ✓</span>}
      </div>
      <FormError error={error} />
    </form>
  );
}

// ── Main Account page ────────────────────────────────────────────

export default function Account() {
  const { me, setMe } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      await apiClient.delete("/api/v1/me");
      setMe(null);
      navigate("/");
    } catch (err) {
      setDeleteError((err as Error).message);
      setDeleting(false);
    }
  };

  if (!me) return null;

  const isOrgOwner = me.user.is_owner && !!me.organization;

  return (
    <div className="container">
      <div className="row mb-4 items-center">
        <h1 className="m-0">Your profile</h1>
        <Link
          to={`/app/participants/${me.user.id}`}
          className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
        >
          View public profile →
        </Link>
      </div>

      {/* Identity card */}
      <div className="card mb-6">
        <h3 className="mt-0 mb-4">Identity</h3>

        <div className="mb-4">
          <AvatarSection
            currentUrl={me.user.avatar_url}
            name={me.user.name}
            onUpdated={(url) =>
              setMe((m) => m ? { ...m, user: { ...m.user, avatar_url: url } } : m)
            }
          />
        </div>

        <div className="space-y-3">
          <div>
            <p className="muted mb-1 text-xs font-semibold uppercase tracking-wide">Name</p>
            <EditNameSection
              currentName={me.user.name}
              onSaved={(name) =>
                setMe((m) => m ? { ...m, user: { ...m.user, name } } : m)
              }
            />
          </div>

          <div>
            <p className="muted mb-1 text-xs font-semibold uppercase tracking-wide">Email</p>
            <span className="text-gray-700">{me.user.email}</span>
          </div>

          <div>
            <p className="muted mb-1 text-xs font-semibold uppercase tracking-wide">Organization</p>
            {me.organization ? (
              <span>
                {isOrgOwner ? (
                  <Link to={`/app/organizations/${me.organization.id}`}>
                    {me.organization.name}
                  </Link>
                ) : (
                  me.organization.name
                )}
                {isOrgOwner && <span className="badge open ml-2">Owner</span>}
              </span>
            ) : (
              <Link to="/app/register-organization" className="text-sm text-blue-600 hover:underline">
                Register your NGO →
              </Link>
            )}
          </div>

          <div>
            <p className="muted mb-1 text-xs font-semibold uppercase tracking-wide">Password</p>
            <ChangePasswordSection />
          </div>
        </div>
      </div>

      {/* Location + bio */}
      <LocationForm
        initial={{
          current_city: me.user.current_city,
          current_country: me.user.current_country,
          latitude: me.user.latitude,
          longitude: me.user.longitude,
          map_visibility: me.user.map_visibility,
          bio: me.user.bio,
          languages: me.user.languages,
          expertises: me.user.expertises,
        }}
        onSaved={() => {
          apiClient.get("/api/v1/me").then((updated) =>
            setMe(updated as typeof me),
          );
        }}
      />

      {/* GDPR delete */}
      <div className="card border border-red-400">
        <h3 className="mt-0 text-red-600">Delete account and data</h3>
        <p>
          Under the General Data Protection Regulation (GDPR), you have the
          right to request the erasure of your personal data. This action will:
        </p>
        <ul className="pl-6 leading-loose">
          <li>Permanently delete your account and login credentials</li>
          <li>Remove your name, email, bio, and location from the platform</li>
          <li>Remove your pin from the alumni map</li>
          {me.organization && (
            <li>
              If you are the only member of your organization, the organization
              and all its data will also be deleted
            </li>
          )}
        </ul>
        <p className="font-semibold">
          This action is immediate and irreversible. There is no way to recover
          your data.
        </p>

        {!confirming ? (
          <Button variant="danger" onClick={() => setConfirming(true)}>
            Request data deletion
          </Button>
        ) : (
          <div className="mt-3 rounded-lg bg-red-50 p-4">
            <p className="mb-3 mt-0">
              Type <strong>DELETE</strong> below to confirm:
            </p>
            <TextField
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              autoFocus
            />
            <div className="mt-3 flex gap-2">
              <Button
                variant="danger"
                disabled={confirmText !== "DELETE"}
                loading={deleting}
                loadingText="Deleting…"
                onClick={handleDelete}
              >
                Permanently delete my account
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirming(false);
                  setConfirmText("");
                }}
                disabled={deleting}
              >
                Cancel
              </Button>
            </div>
            <FormError error={deleteError} />
          </div>
        )}
      </div>
    </div>
  );
}
