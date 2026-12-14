"use client";
/** DEMO MODE: simulated reID sign-in and reID creation (stands in for the reID SDK while it is fixed). */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "../invest/InvestorUI";

async function startSession(name: string, email?: string) {
  const r = await fetch("/api/demo/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Could not sign in. Try again.");
}

function FakeQr() {
  const cells = Array.from({ length: 21 * 21 }, (_, i) => { const x = i % 21, y = Math.floor(i / 21); const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13); if (finder) { const fx = x % 14 > 6 ? x - 14 : x, fy = y > 13 ? y - 14 : y; return fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx > 1 && fx < 5 && fy > 1 && fy < 5); } return ((x * 7 + y * 13 + x * y) % 5) < 2; });
  return <svg className="demo-qr" viewBox="0 0 21 21" aria-label="reID sign-in code" role="img">{cells.map((on, i) => on ? <rect key={i} x={i % 21} y={Math.floor(i / 21)} width="1" height="1" /> : null)}</svg>;
}

function Go({ next, go }: { next: string; go: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (go) form.current?.submit(); }, [go]);
  const [path, query] = next.split("?");
  return <form ref={form} action={path} method="get" hidden>{query ? [...new URLSearchParams(query)].map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}</form>;
}

export function DemoSignIn({ next, onClose, initialName = "" }: { next: string; onClose: () => void; initialName?: string }) {
  const [step, setStep] = useState<"id" | "approve" | "done">(initialName ? "approve" : "id");
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [go, setGo] = useState(false);
  async function approve() {
    setError("");
    try { await startSession(name.trim()); setStep("done"); setTimeout(() => setGo(true), 900); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not sign in."); }
  }
  return <Modal title="Login with reID" onClose={onClose}>
    <div className="demo-flow">
      <span className="demo-badge">Demo mode · simulated reID</span>
      {step === "id" ? <form className="demo-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (name.trim().length >= 2) setStep("approve"); }}>
        <label className="iv-form-label">Your reID username or name<input className="iv-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. manoj1" autoFocus required minLength={2} /></label>
        <button className="iv-button iv-primary iv-full" disabled={name.trim().length < 2}>Continue</button>
      </form> : null}
      {step === "approve" ? <div className="demo-approve">
        <div className="demo-qr-wrap"><FakeQr /><span className="demo-scan" aria-hidden="true" /></div>
        <p><strong>Approve on your reID app</strong><br />Scan the code with the reID app, or approve the request we sent to <b>{name}</b>.</p>
        <p className="demo-wait"><i aria-hidden="true" />Waiting for approval…</p>
        <button type="button" className="iv-button iv-primary iv-full" onClick={() => void approve()}>Approve in reID (demo)</button>
        <button type="button" className="demo-link" onClick={() => setStep("id")}>Use a different reID</button>
      </div> : null}
      {step === "done" ? <div className="demo-done"><span className="demo-check" aria-hidden="true">✓</span><strong>Signed in as {name}</strong><p>Opening your dashboard…</p></div> : null}
      {error ? <p className="access-error" role="alert">{error}</p> : null}
      <Go next={next} go={go} />
    </div>
  </Modal>;
}

export function DemoCreate({ next, onClose }: { next: string; onClose: () => void }) {
  const [step, setStep] = useState<"form" | "verify" | "ready">("form");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [phone, setPhone] = useState(""); const [code, setCode] = useState("");
  const [error, setError] = useState(""); const [go, setGo] = useState(false); const [busy, setBusy] = useState(false);
  const handle = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "") || "investor";
  async function finish() {
    setBusy(true); setError("");
    try { await startSession(name.trim(), email.trim()); setGo(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not continue."); setBusy(false); }
  }
  return <Modal title="Create your reID" onClose={onClose}>
    <div className="demo-flow">
      <span className="demo-badge">Demo mode · simulated reID</span>
      <ol className="demo-steps"><li className={step === "form" ? "is-on" : "is-done"}>Details</li><li className={step === "verify" ? "is-on" : step === "ready" ? "is-done" : ""}>Verify</li><li className={step === "ready" ? "is-on" : ""}>Ready</li></ol>
      {step === "form" ? <form className="demo-form" onSubmit={(e: FormEvent) => { e.preventDefault(); setStep("verify"); }}>
        <label className="iv-form-label">Full name<input className="iv-input" value={name} onChange={e => setName(e.target.value)} required minLength={2} autoFocus placeholder="Your name" /></label>
        <label className="iv-form-label">Email<input className="iv-input" type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" /></label>
        <label className="iv-form-label">Mobile number<input className="iv-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+971 50 000 0000" /></label>
        <button className="iv-button iv-primary iv-full iv-signin-continue" disabled={name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email)}>Create reID</button>
      </form> : null}
      {step === "verify" ? <form className="demo-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (/^\d{6}$/.test(code)) setStep("ready"); else setError("Enter the 6-digit code."); }}>
        <p>We sent a 6-digit code to <b>{email}</b>.</p>
        <label className="iv-form-label">Verification code<input className="iv-input demo-code" inputMode="numeric" maxLength={6} value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }} autoFocus placeholder="123456" /></label>
        <p className="demo-hint">Demo: any 6 digits work. <button type="button" className="demo-link" onClick={() => setCode("123456")}>Fill 123456</button></p>
        <button className="iv-button iv-primary iv-full iv-signin-continue" disabled={code.length !== 6}>Verify</button>
        <button type="button" className="demo-link" onClick={() => setStep("form")}>Back</button>
      </form> : null}
      {step === "ready" ? <div className="demo-done">
        <span className="demo-check" aria-hidden="true">✓</span>
        <strong>Your reID is ready</strong>
        <p>@{handle} · identity verified · wallets created on BNB Chain, Ethereum and TRON.</p>
        <button type="button" className="iv-button iv-primary iv-full" disabled={busy} onClick={() => void finish()}>{busy ? "Opening…" : "Continue to my dashboard"}</button>
      </div> : null}
      {error ? <p className="access-error" role="alert">{error}</p> : null}
      <Go next={next} go={go} />
    </div>
  </Modal>;
}
