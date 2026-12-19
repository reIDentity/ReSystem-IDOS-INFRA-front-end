"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { MultichainPortfolioResponse } from "@/lib/platform/api.generated";
import { units } from "@/lib/platform/money";
import { formatShares, unitsPerBlockOf } from "@/lib/platform/portal";
import { announceCart, DataState, InvestorShell, Modal } from "./InvestorUI";
import { useResource } from "./PlatformProvider";
import { CART_KEY, ProductSlots, readCart, SLOTS, useSlot, writeCart, type Slot } from "./ProductSlots";
import { CartItemCheckout } from "./CartCheckout";
import "./DashboardPages.css";

type Cart = Record<string, number>;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function useCart() {
  const store = useSWR<Cart>(CART_KEY, readCart, { revalidateOnFocus: false });
  const cart = store.data ?? {};
  const set = (next: Cart) => { writeCart(next); void store.mutate(next, { revalidate: false }); };
  return { cart, set };
}

/** My dashboard · Portfolio: value summary, allocation, each project owned, and projects not owned yet. */
const INCOME_START = Date.UTC(2027, 1, 20);
export function InvestorPortfolio() {
  const portfolio = useResource<MultichainPortfolioResponse>("multichain/portfolio", 30000);
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const slots = [a, b];
  const { cart, set } = useCart();
  const [now] = useState(() => Date.now());
  const items = portfolio.error ? [] : (portfolio.data?.items ?? []);
  const owned = items.filter(h => /^[0-9]+$/.test(h.totalShares) && BigInt(h.totalShares) > 0n);
  const blocks = (h: (typeof items)[number]) => Number(formatShares(h.totalShares, unitsPerBlockOf(h)).replace(/,/g, "")) || 0;
  const claimable = owned.reduce((t, h) => t + h.chains.reduce((s2, c) => s2 + (c.claimableAtomic && /^[0-9]+$/.test(c.claimableAtomic) ? Number(units(c.claimableAtomic, c.usdtDecimals, 6).replace(/,/g, "")) : 0), 0), 0);
  const rows = owned.map(h => { const slot = slots.find(x => x.id === h.projectId); const n = blocks(h); return { h, slot, n, value: n * (slot?.price ?? 0) }; });
  const value = rows.reduce((t, r) => t + r.value, 0);
  const totalBlocks = rows.reduce((t, r) => t + r.n, 0);
  const days = Math.max(0, Math.ceil((INCOME_START - now) / 86400000));
  const notOwned = slots.filter(x => !owned.some(h => h.projectId === x.id));
  const addMore = (slot: Slot, n = slot.minimum) => { set({ ...cart, [slot.id]: (cart[slot.id] ?? 0) + n }); announceCart(slot.title, n); };
  const TONE: Record<string, string> = { violet: "#7c3aed", blue: "#3b82f6" };
  return (
    <InvestorShell page="portfolio" title="Portfolio" subtitle="What you own across Exclusive Seed">
      <section className="pf-hero" aria-label="Portfolio summary">
        <div className="pf-hero-main">
          <small>Portfolio value</small>
          <strong>{usd(value)}</strong>
          <span>{totalBlocks.toLocaleString("en-US")} {totalBlocks === 1 ? "block" : "blocks"} in {rows.length} {rows.length === 1 ? "project" : "projects"} · at Private Seed price</span>
          {value > 0 ? <div className="pf-alloc" aria-label="Allocation by project">{rows.map(r => <i key={r.h.projectId} style={{ flexGrow: r.value || 1, background: TONE[r.slot?.tone ?? "blue"] }} title={r.h.title} />)}</div> : null}
          {value > 0 ? <ul className="pf-legend">{rows.map(r => <li key={r.h.projectId}><i style={{ background: TONE[r.slot?.tone ?? "blue"] }} />{r.h.title}<b>{Math.round((r.value / value) * 100)}%</b></li>)}</ul> : null}
        </div>
        <div className="pf-hero-side">
          <div className="pf-stat"><small>Ready to claim</small><strong>{usd(claimable)}</strong><Link href="/invest/earnings">{claimable > 0 ? "Claim now →" : "My dividends →"}</Link></div>
          <div className="pf-stat"><small>Income starts</small><strong>20 Feb 2027</strong><span>{days > 0 ? `in ${days} days · paid for life` : "Paying now"}</span></div>
        </div>
      </section>
      <DataState loading={portfolio.isLoading} error={portfolio.error} onRetry={() => void portfolio.mutate()} />
      <section className="dp-section" aria-label="Your projects">
        <div className="dp-head"><h2>Your projects</h2><Link href="/invest/projects">Explore more →</Link></div>
        {portfolio.data && !owned.length ? <p className="pf-empty">You don’t own any blocks yet. Start with one block in any project below.</p> : null}
        <div className="pf-grid">
          {rows.map(({ h, slot, n, value: v }) => {
            const share = slot?.total ? (n / slot.total) * 100 : null;
            return (
              <article className="pf-card" key={h.projectId}>
                <div className="pf-cover">{slot?.image ? <Image src={slot.image} alt="" fill sizes="(max-width:760px) 100vw, 520px" unoptimized={slot.image.startsWith("/api/") || slot.image.endsWith(".svg")} /> : null}<span className="pf-chip">{slot?.category ?? "Project"}</span></div>
                <div className="pf-body">
                  <div className="pf-title"><h3>{h.title}</h3><Link href={`/invest/updates#updates-${h.projectId}`} className="pf-live"><i />Live updates</Link></div>
                  <dl className="pf-facts">
                    <div><dt>Blocks</dt><dd>{n.toLocaleString("en-US")}</dd></div>
                    <div><dt>Value</dt><dd>{usd(v)}</dd></div>
                    <div><dt>Your share</dt><dd>{share === null ? "—" : `${share.toLocaleString("en-US", { maximumFractionDigits: 3 })}%`}</dd></div>
                  </dl>
                  <div className="pf-actions">
                    {slot?.open ? <button type="button" className="iv-button iv-primary" onClick={() => addMore(slot)}>+ Buy more</button> : null}
                    <Link className="iv-button" href={`/invest/products/${h.projectId}`}>View project</Link>
                  </div>
                  {cart[h.projectId] ? <Link className="pf-incart" href="/invest/cart">{cart[h.projectId]} {cart[h.projectId] === 1 ? "block" : "blocks"} in cart · Checkout →</Link> : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

    </InvestorShell>
  );
}

/** My dashboard · Projects: the same project cards as the home page, with quick buy. */
export function DashboardProjects() {
  return (
    <InvestorShell page="projects" title="Projects" subtitle="Buy more blocks in any project">
      <div className="dp-projects"><ProductSlots /></div>
    </InvestorShell>
  );
}

const UPDATES: Record<string, { date: string; title: string; text: string }[]> = {
  [SLOTS[0].id]: [
    { date: "Dec 2026", title: "Seed phase is open", text: "Whitelisted investors can now buy IDOS blocks on BNB Smart Chain, Ethereum and TRON. All networks share one supply." },
    { date: "Dec 2026", title: "Approve in the app or the browser", text: "reID sign-in and transaction approvals now also work in the browser with an email code, so investors no longer need the app." },
    { date: "Nov 2026", title: "Verification connected", text: "Identity verification (KYC) runs through reID, so one verified profile works across every product in the ecosystem." },
    { date: "20 Feb 2027", title: "Income starts", text: "Revenue sharing for shareholders begins. Dividends will appear in My dividends, ready to claim." },
  ],
  [SLOTS[1].id]: [
    { date: "Dec 2026", title: "Seed phase is open", text: "INFRA Global blocks are on sale to whitelisted investors at the Seed price." },
    { date: "Oct 2026", title: "reWallet is live", text: "The non-custodial multi-network wallet is live. Investors hold their shares and funds in their own wallet." },
    { date: "Oct 2026", title: "INFRA Network on testnet", text: "The INFRA layer-1 network and the reAED stablecoin are running on testnet ahead of launch." },
    { date: "20 Feb 2027", title: "Income starts", text: "Revenue sharing for shareholders begins. Dividends will appear in My dividends, ready to claim." },
  ],
};

/** My dashboard · Project updates: news from the reSystem team about each project. */
export function ProjectUpdates() {
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  return (
    <InvestorShell page="updates" title="Project updates" subtitle="News from the reSystem team about each project">
      <div className="dp-updates">
        {[a, b].map(slot => (
          <section className="dp-section" id={`updates-${slot.id}`} key={slot.id} aria-label={`${slot.title} updates`}>
            <div className="dp-head">
              <div className="dp-update-title">{slot.image ? <span className="dp-mini"><Image src={slot.image} alt="" fill sizes="40px" unoptimized={slot.image.startsWith("/api/") || slot.image.endsWith(".svg")} /></span> : null}<h2>{slot.title}</h2></div>
              <Link href={`/invest/products/${slot.id}`}>View project →</Link>
            </div>
            <ol className="dp-timeline">
              {(UPDATES[slot.id] ?? []).map(u => <li key={u.title}><time>{u.date}</time><strong>{u.title}</strong><p>{u.text}</p><small>reSystem team</small></li>)}
            </ol>
          </section>
        ))}
      </div>
    </InvestorShell>
  );
}

/** The cart: every project in it is paid here, one after the other, and approved in reID. */
export function CartPage() {
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const { cart, set } = useCart();
  const items = [a, b].filter(s => cart[s.id]);
  const total = items.reduce((t, s) => t + (s.price ?? 0) * cart[s.id], 0);
  const blocks = items.reduce((t, s) => t + cart[s.id], 0);
  // Checkout: one payment per project, shown one after the other in a pop-up.
  const [paying, setPaying] = useState<number | null>(null);
  const [paid, setPaid] = useState<string[]>([]);
  const current = paying !== null ? items[paying] : undefined;
  const step = (s: Slot, dir: 1 | -1) => { const min = Math.max(1, s.minimum); const next = cart[s.id] + dir * min; if (next < min) return; set({ ...cart, [s.id]: Math.min(next, Math.max(min, s.available)) }); };
  const remove = (id: string) => { const next = { ...cart }; delete next[id]; set(next); };
  return (
    <InvestorShell page="cart" title="Cart" subtitle="Review your blocks, then buy">
      <section className="dp-section dp-cart">
        <div className="dp-head"><h2>Your cart</h2><Link href="/invest/explore">Add more projects →</Link></div>
        {items.length ? <div className="ec-layout">
          <ul className="ec-items">
            {items.map(s => <li key={s.id} className="ec-item">
              <div className="ec-thumb" style={{ background: s.tone }}>{s.image ? <Image src={s.image} alt="" width={96} height={96} unoptimized={s.image.endsWith(".svg") || s.image.startsWith("/api/")} /> : null}</div>
              <div className="ec-info">
                <strong>{s.title}</strong>
                <small>{[s.category, s.phase].filter(Boolean).join(" · ")}</small>
                <small>{s.price !== null ? `${s.price.toLocaleString("en-US")} USDT per block` : "Price loading…"}</small>
                <button type="button" className="ec-remove" onClick={() => remove(s.id)}>Remove</button>
              </div>
              <div className="ec-qty" role="group" aria-label={`${s.title} blocks`}>
                <button type="button" aria-label="Fewer blocks" disabled={cart[s.id] <= Math.max(1, s.minimum)} onClick={() => step(s, -1)}>−</button>
                <span>{cart[s.id]}<small>{cart[s.id] === 1 ? "block" : "blocks"}</small></span>
                <button type="button" aria-label="More blocks" onClick={() => step(s, 1)}>+</button>
              </div>
              <b className="ec-line">{s.price !== null ? `${(s.price * cart[s.id]).toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT` : "—"}</b>
            </li>)}
          </ul>
          <aside className="ec-summary" aria-label="Order summary">
            <h3>Order summary</h3>
            <div><span>Projects</span><b>{items.length}</b></div>
            <div><span>Blocks</span><b>{blocks}</b></div>
            <div className="ec-total"><span>Total</span><b>{total.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT</b></div>
            <p>Plus a small network fee. You choose how to pay in the next step; nothing moves until you approve.</p>
            <button type="button" className="iv-button iv-primary ec-buy" onClick={() => { setPaid([]); setPaying(0); }}>Buy now</button>
            <div className="ec-links"><Link href="/invest/explore">Continue shopping</Link><button type="button" onClick={() => set({})}>Cancel order</button></div>
          </aside>
        </div> : <div className="dp-empty"><p>Your cart is empty.</p><Link className="iv-button iv-primary" href="/invest/explore">See projects</Link></div>}
      </section>
      {current ? <Modal title={items.length > 1 ? `Payment ${paying! + 1} of ${items.length} · ${current.title}` : `Pay for ${current.title}`} onClose={() => setPaying(null)}>
        <div className="ec-pay-head"><span>{cart[current.id]} {cart[current.id] === 1 ? "block" : "blocks"} of {current.title}</span><b>{current.price !== null ? `${(current.price * cart[current.id]).toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT` : ""}</b></div>
        <p className="ec-pay-hint">Choose how you want to pay.</p>
        <CartItemCheckout key={current.id} id={current.id} title={current.title} tone={current.tone} quantity={cart[current.id]} onPaid={() => setPaid(p => [...p, current.id])} />
        {paid.includes(current.id) ? <div className="ec-pay-next">{paying! + 1 < items.length ? <button type="button" className="iv-button iv-primary" onClick={() => setPaying(paying! + 1)}>Next: pay for {items[paying! + 1].title} →</button> : <button type="button" className="iv-button iv-primary" onClick={() => { setPaying(null); set({}); }}>Done</button>}</div> : null}
      </Modal> : null}
    </InvestorShell>
  );
}
