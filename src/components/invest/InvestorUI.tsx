"use client";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useActionFeedback, useFeedbackMessage } from "../ActionFeedback";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { ShoppingCart } from "lucide-react";
import useSWR from "swr";
import { usePlatform, useResource } from "./PlatformProvider";
import { WelcomeCard } from "./WelcomeCard";
import { routeResources } from "@/lib/platform/read-ahead";
import { api } from "@/lib/platform/client";
import type { NotificationPage } from "@/lib/platform/api.generated";
import type { HistoryCoverage } from "@/lib/platform/types";
export function Asset({ name, width, height = width, className = "", alt = "", responsive = false }: { name: string; width: number; height?: number; className?: string; alt?: string; responsive?: boolean }) {
  return <Image src={`/images/invest/${name}.svg`} width={width} height={height} alt={alt} className={className} style={responsive ? { height: "auto" } : undefined} />;
}
export function InvestorLogo({ light = false, label }: { light?: boolean; label?: string }) { return <Logo tone={light ? "light" : "dark"} className="iv-logo" label={label} />; }
export function notificationPath(href: string) {
  const transaction = href.match(/^\/transactions\/([a-zA-Z0-9_-]+)$/); if (transaction) return `/invest/activity?intent=${transaction[1]}`;
  const support = href.match(/^\/support\/([a-zA-Z0-9_-]+)$/); if (support) return `/invest/support?ticket=${support[1]}`;
  const project = href.match(/^\/projects\/([a-zA-Z0-9_-]+)$/); if (project) return `/invest/products/${project[1]}`;
  return "/invest/activity";
}
/** Pages of the Exclusive Seed site; everything else is My dashboard. */
/** Shorter tab names for My dashboard on phones, so its tabs fit in two tidy rows. */
const SHORT_TAB: Record<string, string> = { "My dividends": "Dividends", "Project updates": "Updates", "← Exclusive Seed": "← Exclusive Seed" };
const SITE_PAGES = ["home", "explore", "product", "cart", "support", "wallet", "deposit", "withdraw", "activity", "marketplace"];
/** Same storage key as the cart in ProductSlots; kept here to avoid an import cycle. */
export const CART_STORE = "es_cart_v1";
/** SWR key of the header cart count; ProductSlots revalidates it whenever the cart changes. */
export const CART_COUNT_KEY = "es_cart_count";
function readCartCount() { try { const c = JSON.parse(window.localStorage.getItem(CART_STORE) || "{}"); return c && typeof c === "object" ? Object.values(c).filter(v => Number(v) > 0).length : 0; } catch { return 0; } }
/** Tells the header that blocks were added, so it shows the cart notification. */
export function announceCart(title: string, quantity: number) {
  try { window.dispatchEvent(new CustomEvent("es-cart-added", { detail: { title, quantity } })); } catch { /* events unavailable */ }
}

/** Hides the header while scrolling down and brings it back as soon as you scroll up. */
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY; let ticking = false;
    const on = () => {
      if (ticking) return; ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY; const d = y - last;
        if (y < 80) setHidden(false); else if (d > 6) setHidden(true); else if (d < -6) setHidden(false);
        if (Math.abs(d) > 6) last = y; ticking = false;
      });
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return hidden;
}

function CartToast() {
  const [added, setAdded] = useState<{ title: string; quantity: number; at: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ title: string; quantity: number }>).detail; if (d) setAdded({ ...d, at: Date.now() }); };
    window.addEventListener("es-cart-added", on);
    return () => window.removeEventListener("es-cart-added", on);
  }, []);
  useEffect(() => { if (!added) return; const t = window.setTimeout(() => setAdded(null), 6000); return () => window.clearTimeout(t); }, [added]);
  if (!added) return null;
  // Rendered on <body>: the header slides (transform), which would otherwise trap a fixed-position card inside it.
  return createPortal(<div className="iv-cart-toast" role="status" key={added.at}>
    <span className="iv-cart-toast-ok" aria-hidden="true">✓</span>
    <div><strong>Added to your cart</strong><small>{added.quantity} {added.quantity === 1 ? "block" : "blocks"} of {added.title}. Nothing is charged until you pay and approve.</small></div>
    <div className="iv-cart-toast-actions"><Link className="iv-button" href="/invest/cart" onClick={() => setAdded(null)}>View cart</Link><Link className="iv-button iv-primary" href="/invest/cart" onClick={() => setAdded(null)}>Checkout →</Link></div>
    <button type="button" className="iv-cart-toast-x" aria-label="Close" onClick={() => setAdded(null)}>×</button>
  </div>, document.body);
}

export function InvestorShell({ title, subtitle, children, page = "" }: { title: string; subtitle: string; children: ReactNode; page?: string; liveData?: boolean; networkBlock?: number | string | null }) {
  const path = usePathname(); const router = useRouter(); const platform = usePlatform();
  const [account, setAccount] = useState(false); const [notifications, setNotifications] = useState(false);
  const updates = useResource<NotificationPage>("notifications", 60000);
  const accountArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!account && !notifications) return;
    const dismissOutside = (event: PointerEvent) => { if (!accountArea.current?.contains(event.target as Node)) { setAccount(false); setNotifications(false); } };
    const dismissWithEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAccount(false); setNotifications(false);
      accountArea.current?.querySelector<HTMLButtonElement>(notifications ? ".iv-notification" : ".iv-account")?.focus();
    };
    document.addEventListener("pointerdown", dismissOutside); document.addEventListener("keydown", dismissWithEscape);
    return () => { document.removeEventListener("pointerdown", dismissOutside); document.removeEventListener("keydown", dismissWithEscape); };
  }, [account, notifications]);
  function warmLink(target: EventTarget | null) {
    const anchor = (target as Element | null)?.closest?.("a[href]");
    if (!anchor) return;
    try {
      const url = new URL(anchor.getAttribute("href") || "", window.location.href);
      if (url.origin === window.location.origin && !url.pathname.startsWith("/api/")) platform.prefetch?.(routeResources(url.pathname + url.search));
    } catch { /* A malformed link cannot interrupt navigation or the current view. */ }
  }
  const initials = platform.user.name.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase();
  // Two flows: the Exclusive Seed site (promote and purchase) and My dashboard (manage what you own).
  const site = SITE_PAGES.includes(page) || path.includes("/products/");
  const nav = site ? [["Home", "home"], ["Projects", "explore"], ["Wallet", "wallet"], ["Support", "support"], ["My dashboard", "portfolio"]] : [["Portfolio", "portfolio"], ["Projects", "projects"], ["My dividends", "earnings"], ["Project updates", "updates"], ["Wallet", "holdings"], ["Support", "help"], ["← Exclusive Seed", "home"]];
  const active = path.includes("/products/") ? "explore" : page === "cart" ? "" : ["deposit", "withdraw", "marketplace", "activity"].includes(page) ? "wallet" : page;
  const headerHidden = useHideOnScroll() && !account && !notifications;
  // On phones the tab bar scrolls sideways: keep the current tab in view.
  useEffect(() => { try { document.querySelector<HTMLElement>('.iv-header > nav a[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" }); } catch { /* older browsers */ } }, [active]);
  const cart = useSWR(CART_COUNT_KEY, readCartCount, { revalidateOnFocus: true });
  const cartCount = cart.data ?? 0;
  async function logout() { try { if (platform.live) { await api("auth/logout", { method: "POST" }); router.replace("/invest"); router.refresh(); } else { const form = document.createElement("form"); form.method = "post"; form.action = "/api/auth/reid/logout"; document.body.append(form); form.submit(); } } catch { platform.notify("Sign out could not be confirmed. Please retry."); } }
  return <div className={`investor-app iv-${page}`} onPointerOver={event => warmLink(event.target)} onFocusCapture={event => warmLink(event.target)}><div className="iv-frame">
    <header className={`iv-header ${site ? "iv-site-header" : "iv-dash-header"}${headerHidden ? " iv-header-hidden" : ""}`}><Link href={site ? "/invest/home" : "/invest/portfolio"} aria-label={site ? "Exclusive Seed home" : "My dashboard"}><InvestorLogo label={site ? undefined : "My dashboard"} /></Link><nav aria-label={site ? "Exclusive Seed navigation" : "My dashboard navigation"}>{nav.map(([label, slug]) => <Link key={slug} href={`/invest/${slug}`} prefetch={true} aria-label={SHORT_TAB[label] ? label : undefined} aria-current={active === slug ? "page" : undefined}>{SHORT_TAB[label] ? <><span className="iv-tab-long">{label}</span><span className="iv-tab-short" aria-hidden="true">{SHORT_TAB[label]}</span></> : label}</Link>)}</nav><div className="iv-account-area" ref={accountArea}>
      <CartToast /><Link key={cartCount} className={`iv-cart-link${cartCount ? " iv-cart-bump" : ""}`} href="/invest/cart" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}><ShoppingCart size={18} strokeWidth={2} aria-hidden="true" />{cartCount ? <b>{cartCount}</b> : null}</Link>
      <button className="iv-notification" aria-label="Notifications" aria-expanded={notifications} onClick={() => { setNotifications(!notifications); setAccount(false); }}><Asset name="5bcd1" width={18} />{updates.data?.items.some(n => !n.readAt) ? <i /> : null}</button>
      <button className="iv-account" aria-expanded={account} onClick={() => { setAccount(!account); setNotifications(false); }}><span className="iv-avatar">{initials}</span><span><strong>{platform.user.name}</strong><small><Asset name="4489b" width={12} />Connected with reID</small></span><Asset name="6b211" width={14} /></button>
      {account ? <div className="iv-popover"><strong>{platform.user.name}</strong><p>BNB · Ethereum · TRON testnets · INFRA coming soon</p><p className="iv-connected-wallet">{platform.user.wallet}</p><p>Verification: {platform.user.kycStatus === "not_requested" ? "Not requested" : platform.user.kycStatus}</p><Link href="/invest/marketplace" onClick={() => setAccount(false)}>Resale marketplace</Link>{platform.portal ? <Link href="/invest/referrals" onClick={() => setAccount(false)}>Referrals</Link> : null}<button className="iv-button iv-primary iv-full" onClick={() => void logout()}>Sign out</button><Link href="/">Back to website</Link></div> : null}
      {notifications ? <div className="iv-popover"><strong>Notifications</strong>{updates.error ? <p>Notifications are unavailable.</p> : !updates.data ? <p>{platform.live ? "Loading updates…" : "Platform service is not configured."}</p> : updates.data.items.length === 0 ? <p>No updates yet.</p> : updates.data.items.slice(0, 5).map(n => <div className="iv-notice-row" key={n.id}><Link href={notificationPath(n.href)} onClick={() => setNotifications(false)}>{n.title}</Link><small>{n.body}</small>{!n.readAt ? <button className="iv-text-link" onClick={async () => { try { await api(`notifications/${n.id}/read`, { method: "PATCH" }); platform.notify("Notification marked as read.", { kind: "success" }); await updates.mutate(api<NonNullable<typeof updates.data>>("notifications"), { revalidate: false, throwOnError: true }).catch(() => platform.notify("The notification was marked as read. Refresh to see its updated status.")); } catch { platform.notify("Could not mark the notification as read."); } }}>Mark read</button> : null}</div>)}<Link href="/invest/notifications" onClick={() => setNotifications(false)}>View all notifications →</Link></div> : null}
    </div></header>
    <h1 className="iv-sr-only">{title}</h1>{subtitle ? <p className="iv-sr-only">{subtitle}</p> : null}
    {!platform.live ? <div className="iv-service-banner" role="status">Read-only reID connection. The platform backend is not configured. Financial data and actions are unavailable.</div> : null}
    <main className="iv-content">{children}</main>
    <WelcomeCard />
  </div></div>;
}
export function Panel({ children, className = "", title, subtitle }: { children: ReactNode; className?: string; title?: string; subtitle?: string }) { return <section className={`iv-panel ${className}`}>{title ? <h2>{title}</h2> : null}{subtitle ? <p className="iv-muted iv-panel-subtitle">{subtitle}</p> : null}{children}</section>; }
export function Tag({ children, tone = "green" }: { children: ReactNode; tone?: string }) { return <span className={`iv-tag iv-tag-${tone}`}>{children}</span>; }
export function Initials({ name, tone = "blue" }: { name: string; tone?: string }) { return <span className={`iv-initials iv-initials-${tone}`}>{name}</span>; }
export function CopyButton({ value, children = "Copy address", copiedMessage = "Address copied to clipboard.", label = "address" }: { value: string; children?: ReactNode; copiedMessage?: string; label?: string }) {
  const [copied, setCopied] = useState<string | null>(null); const { notify } = useActionFeedback();
  const pending = useRef(false);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(null), 2500); return () => clearTimeout(timer); }, [copied]);
  return <button type="button" className="iv-button iv-small" aria-live="polite" onClick={async () => {
    if (pending.current) return;
    pending.current = true;
    try { await window.navigator.clipboard.writeText(value); setCopied(value); notify(copiedMessage, { kind: "success" }); }
    catch { setCopied(null); notify(`Clipboard access is unavailable. Select and copy the ${label} shown.`); }
    finally { pending.current = false; }
  }}>{copied === value ? "Copied ✓" : children}</button>;
}
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId(); const { registerDialog } = useActionFeedback();
  useEffect(() => { const dialog = ref.current; if (!dialog) return; dialog.showModal(); const release = registerDialog(dialog); return () => { release(); dialog.close(); }; }, [registerDialog]);
  return <dialog ref={ref} className="iv-modal" onCancel={onClose} aria-labelledby={id} onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div className="iv-modal-heading"><h2 id={id}>{title}</h2><button onClick={onClose} aria-label="Close dialog">×</button></div>{children}</dialog>;
}
type DataStateProps = { loading?: boolean; error?: unknown; empty?: boolean; onRetry?: () => void; children?: ReactNode };
export function DataState({ publicView = false, ...props }: DataStateProps & { publicView?: boolean }) {
  return publicView ? <PublicDataState {...props} /> : <PrivateDataState {...props} />;
}
function PublicDataState({ loading, error, empty, onRetry, children }: DataStateProps) {
  useFeedbackMessage(error ? error instanceof Error ? error.message : "Project information is temporarily unavailable." : "");
  if (error) return <div className="iv-form-error"><p>{error instanceof Error ? error.message : "Project information is temporarily unavailable."}</p>{onRetry && <button className="iv-button iv-small" onClick={onRetry}>Retry</button>}</div>;
  if (loading) return <div className="iv-loading-state" role="status"><span className="iv-skeleton" />Loading verified data…</div>;
  if (empty) return <p className="iv-empty">{children || "No records yet."}</p>;
  return null;
}
// Reconnect clears the stale session, then signs in again through the entry screen's working
// reID flow (QR / browser approval on desktop), returning to the same page afterwards.
function ReconnectButton() {
  const [busy, setBusy] = useState(false);
  async function reconnect(form: HTMLFormElement) {
    setBusy(true);
    try { await api("auth/logout", { method: "POST" }); } catch { /* an expired session is already gone */ }
    (form.elements.namedItem("next") as HTMLInputElement).value = window.location.pathname + window.location.search;
    form.submit();
  }
  return <form method="get" action="/access" className="iv-reconnect" onSubmit={e => { e.preventDefault(); void reconnect(e.currentTarget); }}><input type="hidden" name="next" defaultValue="/invest/portfolio" /><button type="submit" className="iv-button iv-small iv-primary" disabled={busy}>{busy ? "Reconnecting…" : "Reconnect with reID"}</button></form>;
}
function PrivateDataState({ loading, error, empty, onRetry, children }: DataStateProps) {
  const { live } = usePlatform();
  const { available: feedbackAvailable } = useActionFeedback();
  useFeedbackMessage(live && error ? error instanceof Error ? error.message : "Data is temporarily unavailable." : "");
  if (!live) return <p className="iv-empty">Connect the platform service to load verified financial data.</p>;
  if (error) return <div className="iv-form-error" role={feedbackAvailable ? undefined : "alert"}><p>{error instanceof Error ? error.message : "Data is temporarily unavailable."}</p><div className="iv-action-row">{onRetry ? <button className="iv-button iv-small" onClick={onRetry}>Retry</button> : null}<ReconnectButton /></div></div>;
  if (loading) return <div className="iv-loading-state" role="status"><span className="iv-skeleton" />Loading verified data…</div>;
  if (empty) return <p className="iv-empty">{children || "No records yet."}</p>;
  return null;
}
export function Provenance({ source, block, updated, coverage }: { source?: string; block?: string; updated?: string; coverage?: HistoryCoverage }) { return <div className="iv-provenance"><p>{source || (block ? "Confirmed on-chain data" : "Awaiting data provenance")}{block ? ` · Block ${block}` : ""}{updated ? ` · Updated ${new Date(updated).toLocaleString()}` : ""}</p>{coverage && coverage.status !== "complete" ? <p role="status">{coverage.status === "pending" ? "History is still being indexed. Earlier activity may not be visible yet." : "History coverage is partial. Some earlier activity may not be visible yet."}</p> : null}</div>; }
