"use client";

import { useEffect, useMemo, useState } from "react";

/* ---------- base64url helpers ---------- */

function b64urlDecode(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function b64urlEncode(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* ---------- claim explanations ---------- */

const CLAIM_INFO: Record<string, { label: string; desc: string }> = {
  iss: { label: "Issuer", desc: "Who created and signed this token — usually your login/auth server." },
  sub: { label: "Subject", desc: "Who this token is about — usually the user ID." },
  aud: { label: "Audience", desc: "Who this token is meant for — the app or API that should accept it." },
  exp: { label: "Expires at", desc: "The moment this token stops working. After this, the server must reject it." },
  iat: { label: "Issued at", desc: "When this token was created." },
  nbf: { label: "Not before", desc: "The token is not valid before this time." },
  jti: { label: "Token ID", desc: "A unique ID for this token — used for blacklists and one-time tokens." },
  name: { label: "Name", desc: "The display name of the user this token belongs to." },
  given_name: { label: "First name", desc: "The user's first name." },
  family_name: { label: "Last name", desc: "The user's last name." },
  email: { label: "Email", desc: "The user's email address." },
  email_verified: { label: "Email verified", desc: "Whether the user's email address has been confirmed." },
  role: { label: "Role", desc: "The user's role — what they are allowed to do." },
  roles: { label: "Roles", desc: "The list of roles this user has — what they are allowed to do." },
  scope: { label: "Scope", desc: "What this token is allowed to access (permissions, space-separated)." },
  azp: { label: "Authorized party", desc: "The app (client ID) this token was issued to." },
  sid: { label: "Session ID", desc: "The login session this token belongs to." },
  auth_time: { label: "Auth time", desc: "When the user actually logged in (last authentication)." },
  updated_at: { label: "Updated at", desc: "When the user's profile was last changed." },
  picture: { label: "Picture", desc: "URL of the user's profile picture." },
  preferred_username: { label: "Username", desc: "The user's preferred username." },
};

function claimInfo(key: string): { label: string; desc: string } {
  return CLAIM_INFO[key] ?? { label: key, desc: "Custom claim — set by the app or service that issued this token." };
}

/* ---------- formatting ---------- */

function fmtDate(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function relativeTo(ts: number, now: number): string {
  const diff = Math.round(ts - now / 1000);
  const abs = Math.abs(diff);
  const unit =
    abs < 60 ? `${abs}s` : abs < 3600 ? `${Math.floor(abs / 60)}m ${abs % 60}s` : abs < 86400 ? `${Math.floor(abs / 3600)}h ${Math.floor((abs % 3600) / 60)}m` : `${Math.floor(abs / 86400)}d ${Math.floor((abs % 86400) / 3600)}h`;
  return diff >= 0 ? `in ${unit}` : `${unit} ago`;
}

function countdown(exp: number, now: number): string {
  let s = Math.max(0, Math.floor(exp - now / 1000));
  const h = Math.floor(s / 3600);
  s %= 3600;
  const m = Math.floor(s / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}h ${pad(m)}m ${pad(sec)}s` : `${pad(m)}m ${pad(sec)}s`;
}

function prettyValue(v: unknown): string {
  if (v === null) return "null";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/* ---------- tiny JSON syntax highlighter ---------- */

function JsonView({ data }: { data: unknown }) {
  const text = JSON.stringify(data, null, 2);
  const tokens = text.split(/("(?:[^"\\]|\\.)*")(\s*:)?/g);
  return (
    <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-[13px] leading-6 text-slate-100">
      <code>
        {tokens.map((tok, i) => {
          if (tok === undefined || tok === "") return null;
          if (/^"/.test(tok)) {
            const isKey = tokens[i + 1] !== undefined && /^\s*:$/.test(tokens[i + 1] ?? "");
            return (
              <span key={i} className={isKey ? "text-sky-300" : "text-emerald-300"}>
                {tok}
              </span>
            );
          }
          if (/^\s*:$/.test(tok)) return <span key={i}>{tok}</span>;
          if (/^-?\d/.test(tok.trim())) return <span key={i} className="text-amber-300">{tok}</span>;
          if (/true|false/.test(tok)) return <span key={i} className="text-fuchsia-300">{tok}</span>;
          if (/null/.test(tok)) return <span key={i} className="text-slate-400">{tok}</span>;
          return <span key={i}>{tok}</span>;
        })}
      </code>
    </pre>
  );
}

/* ---------- types ---------- */

type Decoded = {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  rawHeader: string;
  rawPayload: string;
};

type Warning = { level: "critical" | "warning" | "info"; text: string };

function sampleToken(): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: "user_9f42c1",
    name: "Alex Morgan",
    email: "alex.morgan@example.com",
    iss: "https://auth.jwt-inspector.demo",
    aud: "jwt-inspector-demo-app",
    iat: nowSec - 3600,
    nbf: nowSec - 3600,
    exp: nowSec + 3600,
    jti: "tok_7d3a91c2e5b84f6a",
    roles: ["admin", "editor"],
    scope: "read:posts write:posts",
    email_verified: true,
  };
  return `${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(payload))}.${b64urlEncode("demo-signature-not-a-real-hmac")}`;
}

const DEFAULT_BUILDER_PAYLOAD = `{
  "sub": "user_12345",
  "name": "Test User",
  "email": "test@example.com",
  "role": "admin",
  "iat": 1764680000,
  "exp": 1764683600
}`;

export default function Home() {
  const [token, setToken] = useState("");
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"payload" | "header" | "claims">("claims");
  const [builderPayload, setBuilderPayload] = useState(DEFAULT_BUILDER_PAYLOAD);
  const [builtToken, setBuiltToken] = useState<string | null>(null);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [recent, setRecent] = useState<{ alg: string; iss: string; exp: string; at: string }[]>([]);

  // Load recent-decoded metadata (no token content stored, ever)
  useEffect(() => {
    try {
      const raw = localStorage.getItem("jwt-inspector-recent");
      if (raw) setRecent(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  // Live ticking clock while a token with expiry is shown
  useEffect(() => {
    if (!decoded) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [decoded]);

  const expSec = decoded && typeof decoded.payload.exp === "number" ? decoded.payload.exp : null;
  const iatSec = decoded && typeof decoded.payload.iat === "number" ? decoded.payload.iat : null;
  const nbfSec = decoded && typeof decoded.payload.nbf === "number" ? decoded.payload.nbf : null;

  const status: "valid" | "expired" | "not-yet" | null = useMemo(() => {
    if (!decoded) return null;
    const nowSec = now / 1000;
    if (expSec !== null && expSec <= nowSec) return "expired";
    if (nbfSec !== null && nbfSec > nowSec) return "not-yet";
    return "valid";
  }, [decoded, expSec, nbfSec, now]);

  const warnings: Warning[] = useMemo(() => {
    if (!decoded) return [];
    const list: Warning[] = [];
    const alg = String(decoded.header.alg ?? "");
    const nowSec = now / 1000;
    if (alg === "none") {
      list.push({ level: "critical", text: "Algorithm is \"none\" — this token has NO signature. Anyone can forge it. Most servers reject alg:none tokens outright." });
    } else if (alg.startsWith("HS")) {
      list.push({ level: "info", text: `Signed with ${alg} (symmetric key). Anyone who knows the shared secret can create valid tokens — keep the secret private.` });
    } else if (alg.startsWith("RS") || alg.startsWith("ES") || alg.startsWith("PS")) {
      list.push({ level: "info", text: `Signed with ${alg} (asymmetric key). It is verified with a public key, so the signing key never has to be shared.` });
    } else if (alg) {
      list.push({ level: "warning", text: `Unusual algorithm "${alg}". Double-check it is one your server actually supports.` });
    }
    if (!decoded.signature) {
      list.push({ level: "warning", text: "This token has an empty signature part." });
    }
    if (expSec === null) {
      list.push({ level: "warning", text: "No \"exp\" claim — this token never expires. If it leaks, it works forever. Always set an expiry." });
    } else if (expSec <= nowSec) {
      list.push({ level: "critical", text: "This token has EXPIRED. A server should reject it." });
    } else if (expSec - nowSec < 900) {
      list.push({ level: "warning", text: "This token expires in less than 15 minutes — refresh it soon." });
    }
    if (nbfSec !== null && nbfSec > nowSec) {
      list.push({ level: "warning", text: "This token is not valid yet (nbf is in the future)." });
    }
    if (iatSec !== null && iatSec > nowSec + 60) {
      list.push({ level: "warning", text: "Issued-at time is in the future — the issuer's clock may be wrong." });
    }
    const sensitive = Object.keys(decoded.payload).filter((k) => /pass(word)?|secret|api[_-]?key|private|credit|ssn/i.test(k));
    if (sensitive.length > 0) {
      list.push({ level: "critical", text: `Sensitive-looking data inside the token: ${sensitive.join(", ")}. Anyone who can read a JWT can read these — never put secrets in a token.` });
    }
    return list;
  }, [decoded, expSec, nbfSec, iatSec, now]);

  function decode(input: string) {
    const t = input.trim();
    setError(null);
    setDecoded(null);
    if (!t) {
      setError("Paste a JWT first — it looks like three base64 parts separated by dots.");
      return;
    }
    const parts = t.split(".");
    if (parts.length !== 3) {
      setError(`A JWT has exactly 3 parts separated by dots (header.payload.signature). Yours has ${parts.length}.`);
      return;
    }
    try {
      const header = JSON.parse(b64urlDecode(parts[0]));
      const payload = JSON.parse(b64urlDecode(parts[1]));
      if (typeof header !== "object" || header === null || Array.isArray(header)) throw new Error("header");
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw new Error("payload");
      const d: Decoded = { header, payload, signature: parts[2], rawHeader: parts[0], rawPayload: parts[1] };
      setDecoded(d);
      const iss = typeof payload.iss === "string" ? payload.iss : "—";
      const entry = {
        alg: String(header.alg ?? "?"),
        iss,
        exp: typeof payload.exp === "number" ? fmtDate(payload.exp) : "no expiry",
        at: new Date().toLocaleTimeString(),
      };
      setRecent((prev) => {
        const next = [entry, ...prev.filter((r) => r.iss !== entry.iss || r.exp !== entry.exp)].slice(0, 5);
        try {
          localStorage.setItem("jwt-inspector-recent", JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    } catch {
      setError("Could not decode this token. Check that all three parts are valid base64url JSON — the header and payload must each be a JSON object.");
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(label);
        setTimeout(() => setCopied(null), 1800);
      })
      .catch(() => setCopied(null));
  }

  function buildTestToken(signed: boolean) {
    setBuilderError(null);
    setBuiltToken(null);
    try {
      const payload = JSON.parse(builderPayload);
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        setBuilderError("The payload must be a JSON object (curly braces with key/value pairs).");
        return;
      }
      const header = signed ? { alg: "HS256", typ: "JWT" } : { alg: "none", typ: "JWT" };
      const sig = signed ? b64urlEncode("demo-signature-not-a-real-hmac") : "";
      setBuiltToken(`${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(payload))}.${sig}`);
    } catch {
      setBuilderError("That is not valid JSON. Check for missing commas, quotes or brackets.");
    }
  }

  const claimEntries = decoded ? Object.entries(decoded.payload) : [];

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-xl text-white">🔐</span>
            <div>
              <p className="text-lg font-bold leading-tight">JWT Inspector</p>
              <p className="text-xs text-slate-500">Decode any JSON Web Token, instantly</p>
            </div>
          </div>
          <span className="hidden rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 sm:block">
            🔒 100% client-side — nothing is uploaded
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        {/* Hero */}
        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            See what&apos;s <span className="text-brand-600">inside</span> any JWT.
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-slate-600 sm:text-lg">
            Paste a token and instantly read its header, payload and claims in plain English — with a live
            expiry countdown and security warnings. Your token never leaves your browser.
          </p>
        </div>

        {/* Input */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <label htmlFor="token" className="mb-2 block text-sm font-semibold">
            Your JWT
          </label>
          <textarea
            id="token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
            rows={4}
            spellCheck={false}
            className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => decode(token)}
              className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              🔍 Decode token
            </button>
            <button
              onClick={() => {
                const s = sampleToken();
                setToken(s);
                decode(s);
              }}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              ✨ Try a sample token
            </button>
            <button
              onClick={() => {
                setToken("");
                setDecoded(null);
                setError(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear
            </button>
            {token && (
              <button
                onClick={() => copy(token, "token")}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                {copied === "token" ? "✓ Copied!" : "📋 Copy token"}
              </button>
            )}
          </div>
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">⚠️ {error}</p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Tip: tokens from your browser&apos;s dev tools, Postman or an auth response all work. Nothing you paste is
            sent anywhere — decoding happens entirely in this page.
          </p>
        </section>

        {/* Results */}
        {decoded && (
          <div className="mt-6 space-y-6">
            {/* Status banner */}
            <section
              className={`rounded-2xl border p-4 sm:p-5 ${
                status === "valid"
                  ? "border-emerald-200 bg-emerald-50"
                  : status === "expired"
                    ? "border-red-200 bg-red-50"
                    : "border-amber-200 bg-amber-50"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">
                    {status === "valid" ? "✅ Valid token" : status === "expired" ? "⛔ Token expired" : "⏳ Not valid yet"}
                  </p>
                  <p className="text-sm text-slate-600">
                    Algorithm <span className="font-mono font-semibold">{String(decoded.header.alg ?? "?")}</span>
                    {" · "}
                    {typeof decoded.header.typ === "string" ? `Type ${decoded.header.typ} · ` : ""}
                    {claimEntries.length} claim{claimEntries.length === 1 ? "" : "s"} in the payload
                  </p>
                </div>
                {expSec !== null && (
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {status === "expired" ? "Expired" : "Expires in"}
                    </p>
                    <p className={`font-mono text-2xl font-bold tabular-nums ${status === "expired" ? "text-red-600" : "text-slate-900"}`}>
                      {status === "expired" ? "—" : countdown(expSec, now)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {fmtDate(expSec)} ({relativeTo(expSec, now)})
                    </p>
                  </div>
                )}
              </div>

              {/* Timeline */}
              {(iatSec !== null || nbfSec !== null || expSec !== null) && (
                <div className="mt-4 grid gap-2 border-t border-slate-200/70 pt-4 sm:grid-cols-3">
                  {[
                    { label: "Issued", ts: iatSec },
                    { label: "Valid from", ts: nbfSec },
                    { label: "Expires", ts: expSec },
                  ].map(({ label, ts }) => (
                    <div key={label} className="rounded-lg bg-white/70 px-3 py-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                      <p className="text-sm font-medium">{ts !== null ? fmtDate(ts) : "—"}</p>
                      <p className="text-xs text-slate-500">{ts !== null ? relativeTo(ts, now) : "not set"}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Warnings */}
            {warnings.length > 0 && (
              <section className="space-y-2">
                {warnings.map((w, i) => (
                  <div
                    key={i}
                    className={`rounded-xl border px-4 py-3 text-sm ${
                      w.level === "critical"
                        ? "border-red-200 bg-red-50 text-red-800"
                        : w.level === "warning"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-sky-200 bg-sky-50 text-sky-800"
                    }`}
                  >
                    <span className="mr-2 font-bold">
                      {w.level === "critical" ? "🚨" : w.level === "warning" ? "⚠️" : "ℹ️"}
                    </span>
                    {w.text}
                  </div>
                ))}
              </section>
            )}

            {/* Tabs: claims / payload / header */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-3">
                {(
                  [
                    ["claims", "📖 Claims explained"],
                    ["payload", "📦 Payload JSON"],
                    ["header", "🧾 Header JSON"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={`rounded-t-lg px-4 py-2 text-sm font-semibold ${
                      activeTab === key ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  onClick={() => copy(JSON.stringify(decoded.payload, null, 2), "payload")}
                  className="ml-auto mb-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                >
                  {copied === "payload" ? "✓ Copied payload" : "📋 Copy payload JSON"}
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {activeTab === "claims" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                          <th className="pb-2 pr-3">Claim</th>
                          <th className="pb-2 pr-3">Value</th>
                          <th className="pb-2">What it means</th>
                        </tr>
                      </thead>
                      <tbody>
                        {claimEntries.map(([key, value]) => {
                          const info = claimInfo(key);
                          const display =
                            (key === "exp" || key === "iat" || key === "nbf" || key === "auth_time") && typeof value === "number"
                              ? `${fmtDate(value)} (${relativeTo(value, now)})`
                              : prettyValue(value);
                          return (
                            <tr key={key} className="border-b border-slate-100 align-top last:border-0">
                              <td className="py-2.5 pr-3">
                                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] font-semibold text-brand-700">
                                  {key}
                                </code>
                                <p className="mt-0.5 text-xs font-semibold text-slate-700">{info.label}</p>
                              </td>
                              <td className="max-w-[220px] break-words py-2.5 pr-3 font-mono text-[13px]">{display}</td>
                              <td className="py-2.5 text-slate-600">{info.desc}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {activeTab === "payload" && <JsonView data={decoded.payload} />}
                {activeTab === "header" && (
                  <div>
                    <JsonView data={decoded.header} />
                    <button
                      onClick={() => copy(JSON.stringify(decoded.header, null, 2), "header")}
                      className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                    >
                      {copied === "header" ? "✓ Copied header" : "📋 Copy header JSON"}
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Signature */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="text-base font-bold">✍️ Signature</h2>
              <p className="mt-1 text-sm text-slate-600">
                The signature proves the token was not tampered with — but it can only be verified with the{" "}
                <strong>secret key</strong> (for HS256) or the <strong>public key</strong> (for RS256). This page
                never asks for your secret, so it cannot verify the signature — it only decodes what the token
                openly contains. That is also why you must <strong>never put passwords or secrets inside a JWT</strong>:
                anyone can decode it, just like you just did.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="max-w-full break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs">
                  {decoded.signature ? decoded.signature.slice(0, 64) + (decoded.signature.length > 64 ? "…" : "") : "(empty)"}
                </code>
                {decoded.signature && (
                  <button
                    onClick={() => copy(decoded.signature, "sig")}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                  >
                    {copied === "sig" ? "✓ Copied" : "📋 Copy signature"}
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* Test token builder */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-xl font-bold">🧪 Need a test token?</h2>
          <p className="mt-1 text-sm text-slate-600">
            Edit the payload below and generate a token to test your own app with. Unsigned tokens
            (<code className="rounded bg-slate-100 px-1 font-mono text-xs">alg: none</code>) are rejected by most
            servers — use them only for local testing.
          </p>
          <textarea
            value={builderPayload}
            onChange={(e) => setBuilderPayload(e.target.value)}
            rows={8}
            spellCheck={false}
            className="mt-4 w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => buildTestToken(false)}
              className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Generate unsigned test token
            </button>
            <button
              onClick={() => buildTestToken(true)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              Generate demo-signed token (HS256)
            </button>
          </div>
          {builderError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">⚠️ {builderError}</p>
          )}
          {builtToken && (
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Your test token</p>
                <button
                  onClick={() => copy(builtToken, "built")}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                >
                  {copied === "built" ? "✓ Copied!" : "📋 Copy"}
                </button>
              </div>
              <code className="mt-2 block break-all rounded-lg bg-slate-900 p-3 font-mono text-xs leading-5 text-emerald-300">
                {builtToken}
              </code>
              <button
                onClick={() => {
                  setToken(builtToken);
                  decode(builtToken);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
              >
                🔍 Decode this token above
              </button>
            </div>
          )}
        </section>

        {/* Recently decoded (metadata only) */}
        {recent.length > 0 && (
          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">🕘 Recently decoded</h2>
              <button
                onClick={() => {
                  setRecent([]);
                  try {
                    localStorage.removeItem("jwt-inspector-recent");
                  } catch {
                    /* ignore */
                  }
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear history
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Only the issuer, algorithm and expiry are remembered — never the token itself.
            </p>
            <ul className="mt-3 space-y-2">
              {recent.map((r, i) => (
                <li key={i} className="flex flex-wrap gap-x-4 gap-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="font-mono font-semibold">{r.alg}</span>
                  <span className="break-all text-slate-600">{r.iss}</span>
                  <span className="text-slate-500">expires: {r.exp}</span>
                  <span className="ml-auto text-xs text-slate-400">{r.at}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* How JWTs work */}
        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: "🧾",
              title: "1. Header",
              text: "Says how the token is signed — the algorithm (like HS256) and the type (JWT).",
            },
            {
              icon: "📦",
              title: "2. Payload",
              text: "The actual data: who you are, what you can do, and when the token expires. Base64-encoded, not encrypted — anyone can read it.",
            },
            {
              icon: "✍️",
              title: "3. Signature",
              text: "Created from header + payload + a secret key. If anything changes, the signature breaks — that is how servers detect tampering.",
            },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-2xl">{c.icon}</p>
              <h3 className="mt-2 font-bold">{c.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{c.text}</p>
            </div>
          ))}
        </section>

        <footer className="mt-10 border-t border-slate-200 pt-5 text-center text-xs text-slate-500">
          <p>
            JWT Inspector — built with Next.js, React, TypeScript &amp; Tailwind CSS. Free to use, no sign-up, no
            tracking, no uploads.
          </p>
          <p className="mt-1">Your tokens are decoded in your browser and never sent to any server.</p>
        </footer>
      </div>
    </main>
  );
}
