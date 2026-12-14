"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { ProjectSupplyResponse } from "@/lib/platform/api.generated";
import type { Project } from "@/lib/platform/types";
import { projectArtworkUrl } from "@/lib/platform/media";
import { multichainSaleLimit } from "@/lib/platform/multichain-view";
import { minimumBlocks } from "@/lib/platform/portal";
import { whyBuyFor } from "@/data/project-why-buy";
import { productForProject } from "@/data/products";
import { Modal } from "./InvestorUI";
import { useResource } from "./PlatformProvider";
import "./ProductSlots.css";

const SLOTS = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", tone: "violet" },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", tone: "blue" },
] as const;
const CART_KEY = "es_cart_v1";
type Cart = Record<string, number>;
type Slot = { id: string; title: string; tone: string; price: number | null; total: number | null; available: number; minimum: number; phase: string; image: string | null; headline: string; tagline: string; open: boolean };

const usd = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT`;
const pct = (part: number, total: number | null) => (total ? `${((part / total) * 100).toLocaleString("en-US", { maximumFractionDigits: 3 })}%` : "—");
function readCart(): Cart { try { const c = JSON.parse(window.localStorage.getItem(CART_KEY) || "{}"); return c && typeof c === "object" ? c : {}; } catch { return {}; } }
function writeCart(c: Cart) { try { window.localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch { /* storage may be unavailable */ } }
const checkoutHref = (id: string, qty: number) => `/invest/products/${id}?qty=${qty}#invest`;

function useSlot(def: (typeof SLOTS)[number]): Slot {
  const project = useResource<Project>(`projects/${def.id}`, 0);
  const supply = useResource<ProjectSupplyResponse>(`projects/${def.id}/supply`, 60000);
  const [now] = useState(() => Date.now());
  const s = supply.error ? undefined : supply.data;
  const sale = s ? multichainSaleLimit(s, now) : null;
  const price = sale?.current ? Number(sale.current.priceUsdtMicros) / 1e6 : null;
  const p = project.error ? undefined : project.data;
  const media = p?.media?.find(m => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid));
  const why = whyBuyFor(def.id);
  return {
    id: def.id, title: p?.title || def.title, tone: def.tone, price,
    total: s ? Number(s.maxFractions) : null,
    available: sale ? Number(sale.limit) : 0,
    minimum: minimumBlocks(p),
    phase: sale?.current?.name || "Seed",
    image: media ? projectArtworkUrl(def.id, media.cid, "card") : productForProject(def.id)?.image ?? null,
    headline: why?.pitch?.headline ?? "",
    tagline: why?.tagline ?? "",
    open: !!(sale && sale.limit > 0n && price),
  };
}

function SlotRow({ slot, qty, setQty, inCart, onToggle }: { slot: Slot; qty: number; setQty: (n: number) => void; inCart: boolean; onToggle: () => void }) {
  const min = slot.minimum, max = Math.max(min, Math.min(slot.available, 100000));
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.floor(n) || min));
  const picks = [1, 2, 5, 10].map(k => k * min).filter(n => n <= max);
  const soldPct = slot.total ? Math.round(((slot.total - slot.available) / slot.total) * 100) : null;
  return (
    <article className={`ps-row ps-${slot.tone} ${inCart ? "is-in" : ""}`}>
      <header className="ps-row-head">
        <span className="ps-thumb">{slot.image ? <Image src={slot.image} alt="" fill sizes="96px" unoptimized={slot.image.startsWith("/api/")} /> : <b>{slot.title.slice(0, 2)}</b>}</span>
        <div className="ps-row-title">
          <p className="ps-tag">{slot.tagline}</p>
          <h3>{slot.title}</h3>
          {slot.headline ? <p className="ps-headline">{slot.headline}</p> : null}
        </div>
        <Link className="ps-more" href={`/invest/products/${slot.id}`} aria-label={`${slot.title} details`}>Details ↗</Link>
      </header>
      <div className="ps-meta">
        <span><b>{slot.price ? usd(slot.price) : "—"}</b> per block</span>
        <span><b>{slot.open ? slot.available.toLocaleString("en-US") : "—"}</b> on sale</span>
        <span>Min <b>{min}</b></span>
        <span className="ps-live"><i />{slot.open ? `${slot.phase} open` : "Closed"}</span>
      </div>
      <div className="ps-progress" aria-label={soldPct !== null ? `${soldPct}% sold` : undefined}><span style={{ width: `${soldPct ?? 0}%` }} /><em>{soldPct !== null ? `${soldPct}% sold` : ""}</em></div>
      {slot.open ? <div className="ps-buy">
        <div className="ps-picks" role="group" aria-label={`Blocks of ${slot.title}`}>
          {picks.map(n => <button type="button" key={n} aria-pressed={qty === n} onClick={() => setQty(n)}>{n}</button>)}
          <div className="ps-stepper">
            <button type="button" aria-label="Fewer blocks" disabled={qty <= min} onClick={() => setQty(clamp(qty - 1))}>−</button>
            <input inputMode="numeric" aria-label={`Number of ${slot.title} blocks`} value={qty} onChange={e => setQty(clamp(Number(e.target.value.replace(/\D/g, ""))))} />
            <button type="button" aria-label="More blocks" disabled={qty >= max} onClick={() => setQty(clamp(qty + 1))}>+</button>
          </div>
        </div>
        <div className="ps-foot">
          <span className="ps-pay"><small>{qty} {qty === 1 ? "block" : "blocks"}</small><b>{slot.price ? usd(qty * slot.price) : "—"}</b></span>
          <button type="button" className={`ps-cart-btn ${inCart ? "is-in" : ""}`} aria-pressed={inCart} onClick={onToggle}>{inCart ? "✓ In basket" : "+ Add to basket"}</button>
          <Link className="ps-buy-btn" href={checkoutHref(slot.id, qty)}>Buy now</Link>
        </div>
      </div> : <p className="ps-closed">Purchases are not open right now.</p>}
    </article>
  );
}

function Donut({ parts }: { parts: { key: string; value: number; tone: string }[] }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  const raw = parts.map(p => (p.value / total) * 100);
  // Keep a small project visible next to a large one.
  const lens = parts.length > 1 ? (() => { const bumped = raw.map(l => (l > 0 ? Math.max(l, 6) : 0)); const sum = bumped.reduce((t, l) => t + l, 0) || 1; return bumped.map(l => (l / sum) * 100); })() : raw;
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((t, l) => t + l, 0));
  return <svg className="ps-donut" viewBox="0 0 42 42" aria-hidden="true">
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="5" />
    {parts.map((p, i) => <circle key={p.key} className={`ps-${p.tone}`} cx="21" cy="21" r="15.9" fill="none" stroke="var(--c)" strokeWidth="5" strokeDasharray={`${Math.max(lens[i] - (parts.length > 1 ? 1.5 : 0), 0.5)} ${100 - lens[i]}`} strokeDashoffset={25 - starts[i]} strokeLinecap="butt" />)}
  </svg>;
}

function Basket({ slots, qty, basket, onCheckout }: { slots: Slot[]; qty: Record<string, number>; basket: Cart; onCheckout: () => void }) {
  const chosen = slots.filter(s => basket[s.id]);
  const shown = chosen.length ? chosen : slots;
  const rows = shown.map(s => ({ s, n: chosen.length ? basket[s.id] : qty[s.id], cost: (s.price ?? 0) * (chosen.length ? basket[s.id] : qty[s.id]) }));
  const total = rows.reduce((a, r) => a + r.cost, 0), blocks = rows.reduce((a, r) => a + r.n, 0);
  return (
    <aside className="ps-sim" aria-label="Your basket and simulation">
      <p className="ps-sim-kicker">{chosen.length ? "Your basket" : "Simulation · both projects"}</p>
      <div className="ps-sim-top">
        <Donut parts={rows.map(r => ({ key: r.s.id, value: r.cost, tone: r.s.tone }))} />
        <div><small>Total</small><strong>{usd(total)}</strong><span>{blocks.toLocaleString("en-US")} {blocks === 1 ? "block" : "blocks"} · {rows.length} {rows.length === 1 ? "project" : "projects"}</span></div>
      </div>
      <ul className="ps-sim-lines">{rows.map(r => <li key={r.s.id} className={`ps-${r.s.tone}`}>
        <i />
        <div><b>{r.s.title}</b><small>{r.n} × {r.s.price ? usd(r.s.price) : "—"} · {pct(r.n, r.s.total)} of project</small></div>
        <strong>{usd(r.cost)}</strong>
      </li>)}</ul>
      <div className="ps-sim-income"><div><small>Income starts</small><b>20 Feb 2027</b></div><div><small>Paid</small><b>Lifelong</b></div></div>
      {chosen.length ? <button type="button" className="ps-sim-cta" onClick={onCheckout}>Checkout · {usd(total)}</button> : <p className="ps-sim-hint">Add projects to your basket to buy them together.</p>}
      <p className="ps-sim-note">Simulation of what you would own. Income comes from future project revenue; returns are not guaranteed.</p>
    </aside>
  );
}

export function ProductSlots() {
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const slots = [a, b];
  const store = useSWR(CART_KEY, readCart, { revalidateOnFocus: false });
  const basket = store.data ?? {};
  const setBasket = (next: Cart) => { writeCart(next); void store.mutate(next, { revalidate: false }); };
  const [picked, setPicked] = useState<Record<string, number>>({});
  const qty: Record<string, number> = Object.fromEntries(slots.map(s => [s.id, Math.max(s.minimum, picked[s.id] ?? basket[s.id] ?? s.minimum)]));
  const setQty = (id: string, n: number) => { setPicked(p => ({ ...p, [id]: n })); if (basket[id]) setBasket({ ...basket, [id]: n }); };
  const toggle = (id: string) => { const next = { ...basket }; if (next[id]) delete next[id]; else next[id] = qty[id]; setBasket(next); };
  const [checkout, setCheckout] = useState(false);
  const items = slots.filter(s => basket[s.id]);
  const total = items.reduce((t, s) => t + (s.price ?? 0) * basket[s.id], 0);
  const remove = (id: string) => { const next = { ...basket }; delete next[id]; setBasket(next); };
  return (
    <section id="products" className="ps-section" aria-label="Our products">
      <div className="ps-title"><div><p>Exclusive Seed · {a.phase} round</p><h2>Choose your blocks</h2></div><span className="ps-title-note">1 block = 1 share · income from 20 Feb 2027</span></div>
      <div className="ps-layout">
        <div className="ps-rows">{slots.map(s => <SlotRow key={s.id} slot={s} qty={qty[s.id]} setQty={n => setQty(s.id, n)} inCart={!!basket[s.id]} onToggle={() => toggle(s.id)} />)}</div>
        <Basket slots={slots} qty={qty} basket={basket} onCheckout={() => setCheckout(true)} />
      </div>
      {checkout ? <Modal title="Checkout" onClose={() => setCheckout(false)}>
        <div className="ps-checkout">
          {items.length ? items.map((s, i) => <div className={`ps-line ps-${s.tone}`} key={s.id}>
            <span className="ps-line-n">{i + 1}</span>
            <div><strong>{s.title}</strong><small>{basket[s.id]} {basket[s.id] === 1 ? "block" : "blocks"} · {s.price ? usd(s.price) : "—"} each</small></div>
            <b>{s.price ? usd(basket[s.id] * s.price) : "—"}</b>
            <Link className="ps-buy-btn" href={checkoutHref(s.id, basket[s.id])} onClick={() => remove(s.id)}>Pay</Link>
            <button type="button" className="ps-remove" aria-label={`Remove ${s.title}`} onClick={() => remove(s.id)}>×</button>
          </div>) : <p className="iv-muted">Your basket is empty.</p>}
          {items.length ? <div className="ps-checkout-total"><span>Total</span><b>{usd(total)}</b></div> : null}
          <p className="iv-muted">Each project is its own on-chain purchase: pay them one after another and approve each in reID. You choose the coin on the next screen.</p>
        </div>
      </Modal> : null}
    </section>
  );
}
