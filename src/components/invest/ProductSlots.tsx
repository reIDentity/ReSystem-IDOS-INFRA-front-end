"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import useSWR, { mutate as revalidate } from "swr";
import type { ProjectSupplyResponse } from "@/lib/platform/api.generated";
import type { Project } from "@/lib/platform/types";
import { projectArtworkUrl } from "@/lib/platform/media";
import { multichainSaleLimit } from "@/lib/platform/multichain-view";
import { indicativeYieldLabel, minimumBlocks } from "@/lib/platform/portal";
import { whyBuyFor } from "@/data/project-why-buy";
import { categories, categoryGroup, productForProject, type Category } from "@/data/products";
import { cardDescription } from "@/data/project-copy";
import { PROJECT_PICTURE } from "@/data/project-pictures";
import { announceCart, Modal } from "./InvestorUI";
import { CartItemCheckout } from "./CartCheckout";
import { useResource } from "./PlatformProvider";
import "./ProductSlots.css";
import "./DashboardPages.css";

export const SLOTS = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", tone: "violet" },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", tone: "blue" },
] as const;
export const CART_KEY = "es_cart_v1";
type Cart = Record<string, number>;
export type Slot = { category: string | null; description: string; reasons: string[]; id: string; title: string; tone: string; price: number | null; total: number | null; available: number; minimum: number; roi: string | null; phase: string; image: string | null; headline: string; tagline: string; open: boolean };

const usd = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT`;
const pct = (part: number, total: number | null) => (total ? `${((part / total) * 100).toLocaleString("en-US", { maximumFractionDigits: 3 })}%` : "—");
export function readCart(): Cart { try { const c = JSON.parse(window.localStorage.getItem(CART_KEY) || "{}"); return c && typeof c === "object" ? c : {}; } catch { return {}; } }
export function writeCart(c: Cart) { try { window.localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch { /* storage may be unavailable */ } void revalidate("es_cart_count"); }
const checkoutHref = (id: string, qty: number) => `/invest/products/${id}?qty=${qty}#invest`;

export function useSlot(def: (typeof SLOTS)[number]): Slot {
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
    category: categoryGroup(((p as { category?: string | null } | undefined)?.category ?? productForProject(def.id)?.category ?? null) as Category | null),
    description: p ? cardDescription(p) : "",
    reasons: why?.reasons.map(r => r.title) ?? [],
    total: s ? Number(s.maxFractions) : null,
    available: sale ? Number(sale.limit) : 0,
    minimum: minimumBlocks(p),
    roi: indicativeYieldLabel(p),
    phase: !sale?.current?.name || /^seed$/i.test(sale.current.name) ? "Private Seed" : sale.current.name,
    image: PROJECT_PICTURE[def.id] ?? (media ? projectArtworkUrl(def.id, media.cid, "card") : productForProject(def.id)?.image ?? (def.title === "IDOS" ? "/images/reid.jpg" : "/images/infra-global.jpg")),
    headline: why?.pitch?.headline ?? "",
    tagline: why?.tagline ?? "",
    open: !!(sale && sale.limit > 0n && price),
  };
}

function SlotCard({ slot, qty, setQty, inCart, onCart }: { slot: Slot; qty: number; setQty: (n: number) => void; inCart: number | undefined; onCart: () => void }) {
  const min = slot.minimum, max = Math.max(min, Math.min(slot.available, 100000));
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.floor(n) || min));
  const picks = [1, 2, 5, 10].map(k => k * min).filter(n => n <= max);
  const sold = slot.total !== null ? slot.total - slot.available : null;
  const openShare = slot.total ? Math.max(4, (slot.available / slot.total) * 100) : 0;
  return (
    <article className={`ps-card ps-${slot.tone}`}>
      <div className="ps-media">
        {slot.image ? <Image src={slot.image} alt="" fill sizes="(max-width: 900px) 100vw, 520px" unoptimized={slot.image.startsWith("/api/") || slot.image.endsWith(".svg")} /> : null}
        <span className="ps-badge"><i />{slot.open ? <>{slot.phase}<span className="ps-badge-more"> · open to whitelisted investors</span></> : "Not on sale right now"}</span>
        <div className="ps-media-title"><p className="ps-tag">{slot.tagline}</p><h3>{slot.title}</h3></div>
      </div>
      <div className="ps-body">
        {slot.headline ? <p className="ps-headline">{slot.headline}</p> : null}
        {slot.description || slot.category ? <p className="ps-desc">{slot.category ? <span className="ps-cat">{slot.category}</span> : null}{slot.description}</p> : null}
        {slot.reasons.length ? <div className="ps-why"><p>Why buy</p><ul>{slot.reasons.map(r => <li key={r}>{r}</li>)}</ul></div> : null}
        <dl className={`ps-facts${slot.roi ? " has-roi" : ""}`}>
          <div><dt>Price per block</dt><dd>{slot.price ? usd(slot.price) : "—"}</dd></div>
          <div><dt>On sale</dt><dd>{slot.open ? slot.available.toLocaleString("en-US") : "—"}<small> blocks</small></dd></div>
          <div><dt>Minimum</dt><dd>{min}<small> {min === 1 ? "block" : "blocks"}</small></dd></div>
          {slot.roi ? <div><dt>Estimated ROI</dt><dd>{slot.roi}<small> a year</small></dd></div> : null}
        </dl>
        <div className="ps-supply" aria-label={`${sold ?? "—"} blocks sold, ${slot.available} on sale`}><span style={{ width: `${openShare}%` }} /></div>
        <div className="ps-supply-key"><span>Sold {sold !== null ? sold.toLocaleString("en-US") : "—"}</span><span>On sale {slot.available.toLocaleString("en-US")}</span></div>
        {slot.open ? <>
          <p className="ps-label">How many blocks?</p>
          <div className="ps-picks" role="group" aria-label={`Blocks of ${slot.title}`}>
            {picks.map(n => <button type="button" key={n} aria-pressed={qty === n} onClick={() => setQty(n)}>{n}<small>{slot.price ? usd(n * slot.price) : ""}</small></button>)}
          </div>
          <div className="ps-stepper">
            <button type="button" aria-label="Fewer blocks" disabled={qty <= min} onClick={() => setQty(clamp(qty - 1))}>−</button>
            <input inputMode="numeric" aria-label={`Number of ${slot.title} blocks`} value={qty} onChange={e => setQty(clamp(Number(e.target.value.replace(/\D/g, ""))))} />
            <button type="button" aria-label="More blocks" disabled={qty >= max} onClick={() => setQty(clamp(qty + 1))}>+</button>
            <span className="ps-pay"><small>You pay</small><b>{slot.price ? usd(qty * slot.price) : "—"}</b></span>
          </div>
          <div className="ps-actions">
            <button type="button" className={`ps-cart-btn ${inCart ? "is-in" : ""}`} onClick={onCart}>{inCart ? (inCart === qty ? `✓ In cart · ${inCart}` : `Update cart · ${qty}`) : "Add to cart"}</button>
            <Link className="ps-buy-btn" href={checkoutHref(slot.id, qty)}>Buy now →</Link>
          </div>
        </> : <p className="ps-closed">Purchases are not open right now.</p>}
        <div className="ps-links"><Link className="ps-more ps-view" href={`/invest/products/${slot.id}`} aria-label={`View ${slot.title} product details`}>View product <span aria-hidden="true">→</span></Link><Link className="ps-more ps-updates" href={`/invest/updates#updates-${slot.id}`} aria-label={`Live updates for ${slot.title}`}><i aria-hidden="true" />Live updates <span aria-hidden="true">→</span></Link></div>
      </div>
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
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="5" />
    {parts.map((p, i) => <circle key={p.key} className={`ps-${p.tone}`} cx="21" cy="21" r="15.9" fill="none" stroke="var(--c)" strokeWidth="5" strokeDasharray={`${Math.max(lens[i] - (parts.length > 1 ? 1.5 : 0), 0.5)} ${100 - lens[i]}`} strokeDashoffset={25 - starts[i]} strokeLinecap="butt" />)}
  </svg>;
}

function Simulation({ slots, qty, cartCount, onCheckout }: { slots: Slot[]; qty: Record<string, number>; cartCount: number; onCheckout: () => void }) {
  const [view, setView] = useState<string>("both");
  const shown = view === "both" ? slots : slots.filter(s => s.id === view);
  const rows = shown.map(s => ({ s, n: qty[s.id] ?? s.minimum, cost: s.price ? (qty[s.id] ?? s.minimum) * s.price : 0 }));
  const total = rows.reduce((a, r) => a + r.cost, 0), blocks = rows.reduce((a, r) => a + r.n, 0);
  const max = Math.max(...rows.map(r => r.cost), 1);
  // Indicative yield range set by staff (e.g. "10–30%"); an estimate only, never a promise.
  const range = (roi: string | null) => { const m = roi?.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/) ?? roi?.match(/(\d+(?:\.\d+)?)/); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null; };
  const est = rows.reduce<[number, number] | null>((acc, r) => { const y = range(r.s.roi); if (!y) return acc; const [lo, hi] = acc ?? [0, 0]; return [lo + r.cost * y[0] / 100, hi + r.cost * y[1] / 100]; }, null);
  const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 2 : 0 });
  return (
    <aside className="ps-sim ps-feat" aria-label="Your revenue calculator">
      <div className="ps-feat-glow" aria-hidden="true" />
      <div className="ps-sim-head"><p className="ps-feat-kicker"><i />Your revenue calculator</p>
        <div className="ps-tabs" role="tablist">{[{ id: "both", title: "Both" }, ...slots].map(t => <button type="button" role="tab" key={t.id} aria-selected={view === t.id} onClick={() => setView(t.id)}>{t.title}</button>)}</div>
      </div>
      <div className="ps-feat-hero">
        <div className="ps-feat-ring"><Donut parts={rows.map(r => ({ key: r.s.id, value: r.cost, tone: r.s.tone }))} /><span><b>{blocks.toLocaleString("en-US")}</b><small>{blocks === 1 ? "block" : "blocks"}</small></span></div>
        <div className="ps-feat-total"><small>You pay</small><strong key={total}>{total.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong><span>USDT · excl. network fees</span></div>
      </div>
      <ul className="ps-feat-rows">{rows.map(r => <li key={r.s.id} className={`ps-${r.s.tone}`}>
        <div className="ps-feat-row-top"><span><i />{r.s.title}</span><b>{usd(r.cost)}</b></div>
        <div className="ps-feat-bar"><em style={{ width: `${Math.max(4, (r.cost / max) * 100)}%` }} /></div>
        <small>{r.n} {r.n === 1 ? "block" : "blocks"} · {pct(r.n, r.s.total)} of {r.s.title}</small>
      </li>)}</ul>
      {est ? <div className="ps-feat-est">
        <div><small>Estimated income · per year</small><b>{money(est[0])} – {money(est[1])} USDT</b></div>
        <div><small>About per month</small><b>{money(est[0] / 12)} – {money(est[1] / 12)} USDT</b></div>
      </div> : null}
      <div className="ps-feat-income">
        <div><span aria-hidden="true">◷</span><p><small>Income starts</small><b>20 Feb 2027</b></p></div>
        <div><span aria-hidden="true">∞</span><p><small>Paid</small><b>Lifelong</b></p></div>
      </div>
      {cartCount ? <button type="button" className="ps-feat-cta" onClick={onCheckout}><span>Checkout cart</span><em>{cartCount} {cartCount === 1 ? "item" : "items"} →</em></button> : <p className="ps-sim-hint">Add to cart to buy both projects together.</p>}
      <p className="ps-sim-note">Estimate based on the estimated ROI range for each project. Income comes from future project revenue from 20 Feb 2027; returns are not guaranteed.</p>
    </aside>
  );
}

export function ProductSlots() {
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const slots = [a, b];
  const cartStore = useSWR(CART_KEY, readCart, { revalidateOnFocus: false });
  const cart = cartStore.data ?? {};
  const setCart = (next: Cart) => { writeCart(next); void cartStore.mutate(next, { revalidate: false }); };
  const [picked, setPicked] = useState<Record<string, number>>({});
  const qty: Record<string, number> = Object.fromEntries(slots.map(s => [s.id, Math.max(s.minimum, picked[s.id] ?? cart[s.id] ?? s.minimum)]));
  const [checkout, setCheckout] = useState(false);
  const [category, setCategory] = useState<string>("All");
  const visible = category === "All" ? slots : slots.filter(s => s.category === category);
  const items = slots.filter(s => cart[s.id]);
  const cartTotal = items.reduce((t, s) => t + (s.price ?? 0) * cart[s.id], 0);
  return (
    <section id="products" className="ps-section" aria-label="Our products">
      <div className="ps-title"><div><p>Exclusive Seed · {a.phase}</p><h2>Choose your blocks</h2></div>
        <button type="button" className="ps-cart-pill" disabled={!items.length} onClick={() => { window.location.href = "/invest/cart"; }}>🛒 Cart · {items.length} {items.length === 1 ? "item" : "items"}{items.length ? ` · ${usd(cartTotal)}` : ""}</button>
      </div>
      <div className="ps-filter" role="tablist" aria-label="Product category">
        {categories.map(c => { const n = c === "All" ? slots.length : slots.filter(s => s.category === c).length; return <button type="button" role="tab" key={c} aria-selected={category === c} onClick={() => setCategory(c)}>{c}{n ? <em>{n}</em> : null}</button>; })}
      </div>
      <div className="ps-layout">
        <div className="ps-cards">{visible.length ? null : <p className="ps-empty">No {category.toLowerCase()} projects are on sale yet. More products are coming.</p>}{visible.map(s => <SlotCard key={s.id} slot={s} qty={qty[s.id]} setQty={n => setPicked(p => ({ ...p, [s.id]: n }))} inCart={cart[s.id]} onCart={() => { setCart({ ...cart, [s.id]: qty[s.id] }); announceCart(s.title, qty[s.id]); }} />)}</div>
        <Simulation slots={slots} qty={qty} cartCount={items.length} onCheckout={() => { window.location.href = "/invest/cart"; }} />
      </div>
      {items.length ? <div className="ps-cartbar"><span>{items.map(s => `${s.title} × ${cart[s.id]}`).join("  ·  ")}</span><b>{usd(cartTotal)}</b><Link href="/invest/cart" className="ps-cartbar-go">Checkout</Link><button type="button" className="ps-cartbar-cancel" aria-label="Cancel order and empty the cart" onClick={() => setCart({})}>Cancel</button></div> : null}
      {checkout ? <Modal title={`Checkout · ${items.length} ${items.length === 1 ? "project" : "projects"}`} onClose={() => setCheckout(false)}>
        <div className="ps-checkout">
          {items.length ? items.map(s => <div key={s.id} className="ps-co-wrap">
            <CartItemCheckout id={s.id} title={s.title} tone={s.tone} quantity={cart[s.id]} onPaid={() => undefined} />
            <button type="button" className="ps-remove" aria-label={`Remove ${s.title}`} onClick={() => { const next = { ...cart }; delete next[s.id]; setCart(next); }}>Remove</button>
          </div>) : <p className="iv-muted">Your cart is empty.</p>}
          {items.length ? <div className="ps-checkout-total"><span>Cart total</span><b>{usd(cartTotal)}</b></div> : null}
          <p className="iv-muted">Each project is its own on-chain purchase. Pay them here one after the other and approve each in reID; nothing moves until you approve.</p>
          {items.length ? <div className="ps-co-cancel"><button type="button" className="iv-button" onClick={() => setCheckout(false)}>Close</button><button type="button" className="iv-button dp-cancel" onClick={() => { setCart({}); setCheckout(false); }}>Cancel order</button></div> : null}
        </div>
      </Modal> : null}
    </section>
  );
}
