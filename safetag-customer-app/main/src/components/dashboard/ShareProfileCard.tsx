"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface ActiveCode {
  id: string;
  hint: string;
  permissionLevel: string;
  relationship: string;
  expiresAt: string;
}
interface Guardian {
  id: string;
  maskedEmail: string;
  relationship: string;
  permissionLevel: string;
  linkedAt: string;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
const smallBtn =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

const levelLabel = (l: string) => (l === "EMERGENCY" ? "View + emergency mode" : "View only");

export default function ShareProfileCard({
  profileId,
  codes,
  guardians,
}: {
  profileId: string;
  codes: ActiveCode[];
  guardians: Guardian[];
}) {
  const router = useRouter();
  const [permissionLevel, setPermissionLevel] = useState("VIEW");
  const [relationship, setRelationship] = useState("");
  const [fresh, setFresh] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const res = await fetch(`/api/profiles/${profileId}/share-codes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissionLevel, relationship: relationship.trim() || "Guardian" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create a code");
        return;
      }
      setFresh({ code: data.code, expiresAt: data.expiresAt });
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function call(url: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Something went wrong");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">Share this profile</h2>
      <p className="mt-1 text-sm text-slate-500">
        Give someone you trust access, so they can see this profile and any shared location without using your
        account. Create a one-time code and send it to them. They paste it under <b>Add via code</b> on their own
        dashboard. Nobody ever sees another person&apos;s profile by searching.
      </p>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Access level</label>
          <select className={inputClass} value={permissionLevel} onChange={(e) => setPermissionLevel(e.target.value)}>
            <option value="VIEW">View only (see profile and shared location)</option>
            <option value="EMERGENCY">View + emergency mode (can switch it on/off, edit contacts)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Their relationship to you</label>
          <input
            className={inputClass}
            placeholder="e.g. Mother, Friend"
            maxLength={100}
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
          />
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={generate}
        className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {busy ? "Working…" : "Generate share code"}
      </button>

      {fresh && (
        <div className="mt-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Your one-time code</p>
          <p className="mt-1 select-all font-mono text-2xl font-bold tracking-widest text-emerald-900">{fresh.code}</p>
          <div className="mt-2 flex items-center gap-3">
            <button type="button" className={smallBtn} onClick={() => copy(fresh.code)}>
              {copied ? "Copied ✓" : "Copy code"}
            </button>
            <span className="text-xs text-emerald-800">
              Works once. Expires {new Date(fresh.expiresAt).toLocaleString()}. It is shown only now - copy it before
              you leave this page.
            </span>
          </div>
        </div>
      )}

      <h3 className="mt-6 text-sm font-semibold text-slate-800">Unused codes</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {codes.map((c) => (
          <li key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <span className="text-slate-800">
              <span className="font-mono">SAFE-••••-{c.hint}</span>
              <span className="ml-2 text-xs text-slate-500">
                {c.relationship} · {levelLabel(c.permissionLevel)} · expires {new Date(c.expiresAt).toLocaleString()}
              </span>
            </span>
            <button
              type="button"
              disabled={busy}
              className={smallBtn}
              onClick={() => call(`/api/profiles/${profileId}/share-codes`, { codeId: c.id })}
            >
              Revoke
            </button>
          </li>
        ))}
        {codes.length === 0 && <li className="text-slate-500">No unused codes.</li>}
      </ul>

      <h3 className="mt-6 text-sm font-semibold text-slate-800">People with access</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {guardians.map((g) => (
          <li key={g.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <span className="text-slate-800">
              {g.maskedEmail}
              <span className="ml-2 text-xs text-slate-500">
                {g.relationship} · {levelLabel(g.permissionLevel)} · since {new Date(g.linkedAt).toLocaleDateString()}
              </span>
            </span>
            <button
              type="button"
              disabled={busy}
              className={smallBtn}
              onClick={() => {
                if (confirm("Remove this person's access to the profile?"))
                  call(`/api/profiles/${profileId}/guardians`, { linkId: g.id });
              }}
            >
              Remove access
            </button>
          </li>
        ))}
        {guardians.length === 0 && <li className="text-slate-500">Nobody else has access yet.</li>}
      </ul>
    </div>
  );
}
