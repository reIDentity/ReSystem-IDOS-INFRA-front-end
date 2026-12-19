"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { MultichainPortfolioResponse } from "@/lib/platform/api.generated";
import { units } from "@/lib/platform/money";
import { formatShares, unitsPerBlockOf } from "@/lib/platform/portal";
import { DataState, InvestorShell } from "./InvestorUI";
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
  const addMore = (slot: Slot, n = slot.minimum) => set({ ...cart, [slot.id]: (cart[slot.id] ?? 0) + n });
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
        {portfolio.data && !owned.length ? <div className="dp-empty"><p>You don’t own any blocks yet. Start with one block in any project.</p><Link className="iv-button iv-primary" href="/invest/projects">Explore projects</Link></div> : null}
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
      {notOwned.length ? <section className="dp-section" aria-label="Projects you don’t own yet">
        <div className="dp-head"><h2>Add to your portfolio</h2></div>
        <div className="pf-mini-grid">{notOwned.map(x => <div className="pf-mini" key={x.id}>
          <div className="dp-thumb">{x.image ? <Image src={x.image} alt="" fill sizes="80px" unoptimized={x.image.startsWith("/api/") || x.image.endsWith(".svg")} /> : null}</div>
          <div className="dp-info"><strong>{x.title}</strong><span>{x.price ? `${x.price.toLocaleString("en-US")} USDT per block` : "—"}</span><Link href={`/invest/products/${x.id}`}>View project</Link></div>
          {x.open ? <button type="button" className="iv-button iv-primary" onClick={() => addMore(x)}>{cart[x.id] ? `In cart · ${cart[x.id]}` : "Add 1 block"}</button> : null}
        </div>)}</div>
      </section> : null}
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
  return (
    <InvestorShell page="cart" title="Cart" subtitle="Pay for the blocks in your cart">
      <section className="dp-section dp-cart">
        <div className="dp-head"><h2>Your cart</h2><Link href="/invest/explore">Add more projects →</Link></div>
        {items.length ? <>
          {items.map(s => <div key={s.id} className="ps-co-wrap">
            <CartItemCheckout id={s.id} title={s.title} tone={s.tone} quantity={cart[s.id]} onPaid={() => undefined} />
            <button type="button" className="ps-remove" aria-label={`Remove ${s.title}`} onClick={() => { const next = { ...cart }; delete next[s.id]; set(next); }}>Remove</button>
          </div>)}
          <div className="ps-checkout-total"><span>Cart total</span><b>{total.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT</b></div>
          <p className="iv-muted">Each project is its own on-chain purchase. Pay them here one after the other and approve each in reID; nothing moves until you approve.</p>
          <div className="dp-cart-actions"><Link className="iv-button" href="/invest/explore">Continue shopping</Link><button type="button" className="iv-button dp-cancel" onClick={() => set({})}>Cancel order</button></div>
        </> : <div className="dp-empty"><p>Your cart is empty.</p><Link className="iv-button iv-primary" href="/invest/explore">See projects</Link></div>}
      </section>
    </InvestorShell>
  );
}
