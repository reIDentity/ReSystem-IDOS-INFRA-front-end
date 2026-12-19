"use client";
import Image from "next/image";
import Link from "next/link";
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

/** My dashboard · Portfolio: a recap of what you own, with a quick way to add more blocks. */
export function InvestorPortfolio() {
  const portfolio = useResource<MultichainPortfolioResponse>("multichain/portfolio", 30000);
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const slots = [a, b];
  const { cart, set } = useCart();
  const items = portfolio.error ? [] : (portfolio.data?.items ?? []);
  const owned = items.filter(h => /^[0-9]+$/.test(h.totalShares) && BigInt(h.totalShares) > 0n);
  const blocks = (h: (typeof items)[number]) => Number(formatShares(h.totalShares, unitsPerBlockOf(h)).replace(/,/g, "")) || 0;
  const claimable = owned.reduce((t, h) => t + h.chains.reduce((s, c) => s + (c.claimableAtomic && /^[0-9]+$/.test(c.claimableAtomic) ? Number(units(c.claimableAtomic, c.usdtDecimals, 6).replace(/,/g, "")) : 0), 0), 0);
  const value = owned.reduce((t, h) => t + blocks(h) * (slots.find(s => s.id === h.projectId)?.price ?? 0), 0);
  const addMore = (slot: Slot) => set({ ...cart, [slot.id]: (cart[slot.id] ?? 0) + slot.minimum });
  return (
    <InvestorShell page="portfolio" title="Portfolio" subtitle="What you own across Exclusive Seed">
      <section className="dp-recap" aria-label="Portfolio recap">
        <div><small>Projects</small><strong>{owned.length}</strong></div>
        <div><small>Blocks held</small><strong>{owned.reduce((t, h) => t + blocks(h), 0).toLocaleString("en-US")}</strong></div>
        <div><small>Value at Seed price</small><strong>{usd(value)}</strong></div>
        <div><small>Ready to claim</small><strong>{usd(claimable)}</strong></div>
      </section>
      <DataState loading={portfolio.isLoading} error={portfolio.error} onRetry={() => void portfolio.mutate()} />
      <section className="dp-section" aria-label="Your projects">
        <div className="dp-head"><h2>Your projects</h2><Link href="/invest/projects">Explore more →</Link></div>
        {portfolio.data && !owned.length ? <div className="dp-empty"><p>You don’t own any blocks yet.</p><Link className="iv-button iv-primary" href="/invest/projects">Explore projects</Link></div> : null}
        <div className="dp-grid">
          {owned.map(h => {
            const slot = slots.find(s => s.id === h.projectId);
            const n = blocks(h);
            return (
              <article className="dp-card" key={h.projectId}>
                <div className="dp-thumb">{slot?.image ? <Image src={slot.image} alt="" fill sizes="120px" unoptimized={slot.image.startsWith("/api/")} /> : null}</div>
                <div className="dp-info">
                  <strong>{h.title}</strong>
                  <span>{n.toLocaleString("en-US")} {n === 1 ? "block" : "blocks"}{slot?.price ? ` · ${usd(n * slot.price)}` : ""}</span>
                  <Link href={`/invest/products/${h.projectId}`}>View project</Link>
                </div>
                {slot?.open ? <div className="dp-buy">
                  <button type="button" aria-label={`Add ${slot.minimum} more ${h.title} ${slot.minimum === 1 ? "block" : "blocks"} to cart`} onClick={() => addMore(slot)}>+</button>
                  <small>{cart[h.projectId] ? <Link href="/invest/cart">{cart[h.projectId]} in cart →</Link> : "Buy more"}</small>
                </div> : null}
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
          <section className="dp-section" key={slot.id} aria-label={`${slot.title} updates`}>
            <div className="dp-head">
              <div className="dp-update-title">{slot.image ? <span className="dp-mini"><Image src={slot.image} alt="" fill sizes="40px" unoptimized={slot.image.startsWith("/api/")} /></span> : null}<h2>{slot.title}</h2></div>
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
