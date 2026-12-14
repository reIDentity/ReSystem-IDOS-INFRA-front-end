"use client";
import { ArrowUpRight } from "lucide-react";

import { useEffect, useRef, useState, type FormEvent } from "react";

export type AppDownloads = { ios: string | null; android: string | null };
type Field = "username" | "email" | "password" | "acceptTerms";
type Step = { name: "form" } | { name: "verify"; token: string; email: string; username: string } | { name: "done"; username: string; verified: boolean };

const TERMS_URL = "https://reidwebsite.vercel.app/terms";
const PRIVACY_URL = "https://reidwebsite.vercel.app/privacy";
const RESEND_SECONDS = 60;

async function signup(body: Record<string, unknown>): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const response = await fetch("/api/reid/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", cache: "no-store" });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    return { ok: response.ok, data };
  } catch { return { ok: false, data: { error: "Check your connection and try again." } }; }
}

/** iPhone/iPad (including iPadOS reporting as a Mac) or Android; anything else sees both links. */
function detectDevice(): "ios" | "android" | "other" {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function Download({ platform, url }: { platform: "ios" | "android"; url: string | null }) {
  const label = platform === "ios" ? "Download for iPhone" : "Download for Android";
  if (!url) return <p className="iv-create-soon">{platform === "ios" ? "iPhone" : "Android"} app link coming soon</p>;
  return <a className="iv-button iv-primary iv-create-download" href={url} target="_blank" rel="noopener noreferrer">{label}<span aria-hidden="true"><ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></span></a>;
}

export function CreateReid({ downloads, onBack }: { downloads: AppDownloads; onBack: () => void }) {
  const [step, setStep] = useState<Step>({ name: "form" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Partial<Record<Field, string>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { heading.current?.focus(); }, [step.name]);
  useEffect(() => { if (wait <= 0) return; const timer = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(timer); }, [wait]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setFields({});
    const result = await signup({ action: "register", username: form.get("username"), email: form.get("email"), password: form.get("password"), acceptTerms: form.get("terms") === "on" });
    setBusy(false);
    if (!result.ok || typeof result.data.token !== "string") {
      setError(String(result.data.error || "We couldn’t create your reID. Please try again."));
      setFields((result.data.fields as Partial<Record<Field, string>>) || {});
      return;
    }
    const username = String(form.get("username") || "").trim().toLowerCase();
    setStep({ name: "verify", token: result.data.token, email: String(result.data.email || ""), username });
    setWait(RESEND_SECONDS);
    if (result.data.codeSent === false) setError("Your reID is created, but we couldn’t send the code yet. Use “Send a new code”.");
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || step.name !== "verify") return;
    setBusy(true); setError("");
    const result = await signup({ action: "verify", token: step.token, code: code.trim() });
    setBusy(false);
    if (!result.ok) { setError(String(result.data.error || "That code didn’t work.")); return; }
    setStep({ name: "done", username: step.username, verified: true });
  }

  async function resend() {
    if (busy || wait > 0 || step.name !== "verify") return;
    setBusy(true); setError("");
    const result = await signup({ action: "resend", token: step.token });
    setBusy(false);
    if (!result.ok) { setError(String(result.data.error || "We couldn’t send the code.")); return; }
    setWait(RESEND_SECONDS);
  }

  if (step.name === "verify") return <div className="iv-create">
    <h2 ref={heading} tabIndex={-1}>Check your email</h2>
    <p className="iv-muted">We sent a 6-digit code to <strong>{step.email}</strong>. Enter it to verify your reID.</p>
    <form onSubmit={event => void verify(event)} noValidate>
      <label className="iv-form-label">Verification code<input className="iv-input iv-create-code" name="code" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required aria-invalid={!!error} /></label>
      {error && <p className="iv-form-error" role="alert">{error}</p>}
      <button className="iv-button iv-primary iv-signin-continue" disabled={busy || code.length !== 6}>{busy ? "Verifying…" : "Verify email"}</button>
    </form>
    <div className="iv-create-row"><button type="button" className="iv-create-link" onClick={() => void resend()} disabled={busy || wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button><button type="button" className="iv-create-link" onClick={() => setStep({ name: "done", username: step.username, verified: false })}>Verify later in the app</button></div>
  </div>;

  // The done step only renders in the browser after the form is submitted, so reading the device here is safe.
  const device = step.name === "done" ? detectDevice() : "other";
  if (step.name === "done") return <div className="iv-create">
    <h2 ref={heading} tabIndex={-1}>Your reID is ready</h2>
    <p className="iv-muted">Your ID is <strong>{step.username}@reid</strong>.{step.verified ? " Your email is verified." : " You can verify your email in the reID app."} Install the reID app and sign in with your new account to invest.</p>
    <div className="iv-create-downloads">
      {device !== "android" && <Download platform="ios" url={downloads.ios} />}
      {device !== "ios" && <Download platform="android" url={downloads.android} />}
    </div>
    {device === "ios" && downloads.ios && <p className="iv-create-note">Opens TestFlight. Install TestFlight from the App Store first if you don’t have it.</p>}
    {device === "other" && <p className="iv-create-note">Open this page on your phone to install the app, or use the link for your phone above.</p>}
    <button type="button" className="iv-button iv-signin-continue iv-create-secondary" onClick={onBack}>Back to sign in</button>
  </div>;

  return <div className="iv-create">
    <h2 ref={heading} tabIndex={-1}>Create reID</h2>
    <p className="iv-muted">One account for every reID app. Your username becomes your ID, like amira7@reid.</p>
    <form onSubmit={event => void create(event)} noValidate>
      <label className="iv-form-label">Username<input className="iv-input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={30} required aria-invalid={!!fields.username} aria-describedby={fields.username ? "create-username-error" : undefined} /></label>
      {fields.username && <p id="create-username-error" className="iv-create-field-error">{fields.username}</p>}
      <label className="iv-form-label">Email<input className="iv-input" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} required aria-invalid={!!fields.email} aria-describedby={fields.email ? "create-email-error" : undefined} /></label>
      {fields.email && <p id="create-email-error" className="iv-create-field-error">{fields.email}</p>}
      <label className="iv-form-label">Password<span className="iv-create-password"><input className="iv-input" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={100} required aria-invalid={!!fields.password} aria-describedby="create-password-hint" /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></span></label>
      <p id="create-password-hint" className={fields.password ? "iv-create-field-error" : "iv-create-hint"}>{fields.password || "At least 8 characters, with an uppercase letter and a number."}</p>
      <label className="iv-create-terms"><input type="checkbox" name="terms" required aria-invalid={!!fields.acceptTerms} /> <span>I agree to the <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">Terms of Service</a> and <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span></label>
      {fields.acceptTerms && <p className="iv-create-field-error">{fields.acceptTerms}</p>}
      {error && <p className="iv-form-error" role="alert">{error}</p>}
      <button className="iv-button iv-primary iv-signin-continue" disabled={busy}>{busy ? "Creating your reID…" : "Create reID"}</button>
    </form>
    <button type="button" className="iv-create-link iv-create-back" onClick={onBack}>Already have a reID? Sign in</button>
  </div>;
}
