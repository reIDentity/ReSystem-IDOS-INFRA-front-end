"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MultichainPortfolioResponse } from "@/lib/platform/api.generated";
import { usePlatform, useResource } from "./PlatformProvider";
import "./WelcomeCard.css";

/** Shown on an investor's first two sign-ins in this browser (one per browser session). */
const MAX_SHOWS = 2;
const short = (v?: string | null) => (v && v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v || "");
function memberNumber(id: string) {
  let h = 2166136261;
  for (const c of id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `ES · ${hex.slice(0, 4)} · ${hex.slice(4)}`;
}
function shouldShow(userId: string): boolean {
  try {
    const sessionKey = `es_welcome_session:${userId}`;
    if (window.sessionStorage.getItem(sessionKey)) return false;
    const count = Number(window.localStorage.getItem(`es_welcome_count:${userId}`) || "0");
    if (count >= MAX_SHOWS) return false;
    window.sessionStorage.setItem(sessionKey, "1");
    window.localStorage.setItem(`es_welcome_count:${userId}`, String(count + 1));
    return true;
  } catch { return false; }
}

export function WelcomeCard() {
  const { user, live } = usePlatform();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const portfolio = useResource<MultichainPortfolioResponse>(open ? "multichain/portfolio" : null, 0);
  const [since] = useState(() => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(2)}`; });
  useEffect(() => {
    if (!live || !user.id) return;
    const timer = setTimeout(() => { if (shouldShow(user.id)) setOpen(true); }, 400);
    return () => clearTimeout(timer);
  }, [live, user.id]);
  useEffect(() => {
    if (!open || !canvas.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const c = canvas.current, x = c.getContext("2d"); if (!x) return;
    const d = window.devicePixelRatio || 1; c.width = window.innerWidth * d; c.height = window.innerHeight * d;
    const W = c.width, H = c.height, cols = ["#3b82f6", "#93c5fd", "#ffffff", "#60a5fa"];
    const P = Array.from({ length: 90 }, (_, i) => ({ x: W * (0.2 + Math.random() * 0.6), y: -20 * d - Math.random() * H * 0.3, vx: (Math.random() - 0.5) * 1.2 * d, vy: (Math.random() * 1.5 + 1.2) * d, w: (Math.random() * 6 + 4) * d, h: (Math.random() * 3 + 2) * d, a: Math.random() * 6, s: (Math.random() - 0.5) * 0.06, sw: Math.random() * 6, c: cols[i % 4] }));
    let raf = 0;
    const tick = () => { x.clearRect(0, 0, W, H); let alive = 0; for (const p of P) { p.sw += 0.03; p.x += p.vx + Math.sin(p.sw) * 0.6 * d; p.y += p.vy; p.a += p.s; if (p.y < H + 20) { alive++; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.sw))); x.restore(); } } if (alive) raf = requestAnimationFrame(tick); };
    const start = setTimeout(tick, 500);
    return () => { clearTimeout(start); cancelAnimationFrame(raf); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [open]);
  if (!open) return null;
  const first = user.name.split(/\s+/)[0] || "Investor";
  const verified = user.kycStatus === "approved";
  const tron = portfolio.error ? null : portfolio.data?.tronWallet;
  return <>
    <canvas ref={canvas} className="wc-confetti" aria-hidden="true" />
    <div className="wc-overlay" onClick={e => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="wc-sheet" role="dialog" aria-modal="true" aria-labelledby="wc-title">
        <p className="wc-kick"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#3b82f6" strokeWidth="2.6" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10" /></svg>Exclusive Seed</p>
        <h2 id="wc-title">Welcome aboard, {first}.</h2>
        <p className="wc-lead">Your investor profile is set up and connected. This is your membership.</p>
        <div className="wc-card" aria-label="Investor card">
          <svg className="wc-guil" viewBox="0 0 400 252" preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <ellipse key={i} cx="330" cy="40" rx={60 + i * 16} ry={38 + i * 11} fill="none" stroke="#fff" strokeOpacity={0.1 - i * 0.006} />)}</svg>
          <div className="wc-row"><span className="wc-brand"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10" /></svg><span>Exclusive Seed<small>Investor card</small></span></span><span className="wc-holo" aria-hidden="true" /></div>
          <div className="wc-mid"><span className="wc-chip" aria-hidden="true" /><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M8 8a6 6 0 0 1 0 8M12 5a10 10 0 0 1 0 14M16 3a13 13 0 0 1 0 18" /></svg></div>
          <div className="wc-num">{memberNumber(user.id)}</div>
          <div className="wc-foot"><div><small>Holder</small><b>{first}</b></div><div><small>Since</small><b>{since}</b></div><div className="wc-tier"><small>Tier</small><b>Private Seed</b></div></div>
        </div>
        <ul className="wc-list">
          <li><span>✓</span><b>{verified ? "Identity verified" : "Verification pending"}</b><small>one sign-in, every product</small></li>
          <li><span>✓</span><b>Wallets connected</b><small>{[short(user.wallet), short(tron)].filter(Boolean).join(" · ")}</small></li>
          <li><span>✓</span><b>Private Seed access</b><small>whitelisted</small></li>
        </ul>
        <div className="wc-cta"><button type="button" className="wc-primary" onClick={() => { setOpen(false); router.push("/invest/portfolio"); }}>Enter my dashboard</button><button type="button" className="wc-secondary" onClick={() => setOpen(false)}>Close</button></div>
      </div>
    </div>
  </>;
}
