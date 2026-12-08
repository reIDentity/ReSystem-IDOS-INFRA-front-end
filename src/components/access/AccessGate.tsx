"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./access.css";

type Fields = { name: string; email: string; phone: string; message: string };

export function AccessGate({ next }: { next: string }) {
  const [mode, setMode] = useState<"password" | "request" | "sent">("password");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Fields>({ name: "", email: "", phone: "", message: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Fields>>({});

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!password.trim()) return setError("Enter your invite password.");
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, next }), signal: AbortSignal.timeout(20000) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      window.location.assign(data.next || "/");
    } catch (problem) { setError(problem instanceof Error && problem.name !== "TimeoutError" ? problem.message : "The request timed out. Please try again."); setBusy(false); }
  }

  async function request(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setFieldErrors({});
    try {
      const res = await fetch("/api/access/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields), signal: AbortSignal.timeout(20000) });
      const data = await res.json().catch(() => ({}));
      if (data.errors) { setFieldErrors(data.errors); return; }
      if (!res.ok) throw new Error(data.error || "We couldn’t send your request.");
      setMode("sent");
    } catch (problem) { setError(problem instanceof Error && problem.name !== "TimeoutError" ? problem.message : "The request timed out. Please try again."); }
    finally { setBusy(false); }
  }

  const set = (key: keyof Fields) => (e: { target: { value: string } }) => setFields(f => ({ ...f, [key]: e.target.value }));
  const switchTo = (m: "password" | "request") => { setMode(m); setBusy(false); setError(""); setFieldErrors({}); };

  return (
    <main className="access-page">
      <header className="access-header">
        <span className="access-brand" aria-label="Private Invite Seed"><Image src="/images/access/investment-mark.svg" alt="" width={18} height={19} /><span>Private Invite Seed</span></span>
      </header>

      <section className="access-card">
        <div className="access-visual">
          <Image src="/images/access/invite-campus.jpg" alt="" fill priority sizes="(max-width: 640px) 90vw, 400px" />
        </div>

        {mode === "password" && <>
          <h1>Exclusive Invite Only</h1>
          <form onSubmit={unlock} noValidate>
            <div className="access-input access-password">
              <input type={show ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" aria-label="Invite password" autoComplete="current-password" autoFocus />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={22} /> : <Eye size={22} />}</button>
            </div>
            {error && <p className="access-error" role="alert">{error}</p>}
            <button className="access-submit" disabled={busy}>{busy ? "Checking…" : "Submit"}</button>
          </form>
          <button type="button" className="access-link" onClick={() => switchTo("request")}>Request Access</button>
        </>}

        {mode === "request" && <>
          <h1>Request Access</h1>
          <p className="access-sub">Send your details and we’ll email you an access code.</p>
          <form onSubmit={request} noValidate>
            <div className="access-input"><input value={fields.name} onChange={set("name")} placeholder="Full name" aria-label="Full name" autoComplete="name" /></div>
            {fieldErrors.name && <p className="access-error">{fieldErrors.name}</p>}
            <div className="access-input"><input type="email" value={fields.email} onChange={set("email")} placeholder="Email address" aria-label="Email address" autoComplete="email" /></div>
            {fieldErrors.email && <p className="access-error">{fieldErrors.email}</p>}
            <div className="access-input"><input type="tel" value={fields.phone} onChange={set("phone")} placeholder="Phone (optional)" aria-label="Phone" autoComplete="tel" /></div>
            <div className="access-input"><textarea value={fields.message} onChange={set("message")} placeholder="Message (optional)" aria-label="Message" rows={3} /></div>
            {error && <p className="access-error" role="alert">{error}</p>}
            <button className="access-submit" disabled={busy}>{busy ? "Sending…" : "Submit"}</button>
          </form>
          <button type="button" className="access-link" onClick={() => switchTo("password")}>I have a password</button>
        </>}

        {mode === "sent" && <>
          <h1>Request sent</h1>
          <p className="access-sub">Thanks, {fields.name.split(" ")[0]}. We’ll email your access code to <strong>{fields.email}</strong>.</p>
          <button type="button" className="access-submit" onClick={() => switchTo("password")}>Enter password</button>
        </>}

        <div className="access-divider"><span>or</span></div>
        <div className="access-ctas">
          <Link className="access-cta access-cta-primary" href="/invest" prefetch={false}>Login with reID</Link>
          <Link className="access-cta" href="/invest?create=1" prefetch={false}>Create reID</Link>
        </div>
      </section>
    </main>
  );
}
