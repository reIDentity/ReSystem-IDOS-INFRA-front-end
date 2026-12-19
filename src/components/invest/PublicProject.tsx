"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import useSWR from "swr";
import type { ChainsResponse, ProjectSupplyResponse, SalePhasesResponse } from "@/lib/platform/api.generated";
import type { Project, ProjectState } from "@/lib/platform/types";
import { publicIpfsUrl } from "@/lib/platform/media";
import { projectContributionPath, PublicProjectError, publicSale, readPublicChains, readPublicProject } from "@/lib/platform/public-project";
import { multichainNetworks, multichainSaleLimit, multichainState, phasedView } from "@/lib/platform/multichain-view";
import { COMING_SOON_LABEL, COMING_SOON_NOTICE, isComingSoon, minimumBlocks } from "@/lib/platform/portal";
import { ActionFeedbackProvider } from "../ActionFeedback";
import { DataState, InvestorLogo } from "./InvestorUI";
import Image from "next/image";
import { projectArtworkUrl } from "@/lib/platform/media";
import { units } from "@/lib/platform/money";
import { whyBuyFor } from "@/data/project-why-buy";
import { productForProject } from "@/data/products";
import { PROJECT_PICTURE } from "@/data/project-pictures";
import simple from "./PublicProjectSimple.module.css";
import "./ProductDetail.css";
import "./DashboardProject.css";
import styles from "./ProjectPageDesign.module.css";

const readOptions = { shouldRetryOnError: false, refreshInterval: 30000 };
/** In the dashboard the block calculator drives the real purchase: the quantity is shared and `panel` replaces the sign-in CTA. */
export type DashboardBuy = { qty: number; onQty: (n: number) => void; panel: ReactNode; allocation?: ReactNode };
function ProjectPage({ id, initialProject, buy }: { id: string; initialProject?: Project; buy?: DashboardBuy }) {
  const project = useSWR(["public-project", id], () => readPublicProject<Project>(id), { ...readOptions, ...(initialProject ? { fallbackData: initialProject, revalidateOnMount: false } : {}) });
  const p = project.error ? undefined : project.data;
  const multichain = p?.deploymentMode === "MULTICHAIN";
  const state = useSWR(p && !multichain ? ["public-project-chain", id] : null, () => readPublicProject<ProjectState>(id, "chain"), readOptions);
  const phases = useSWR(p?.businessOpportunity && !multichain ? ["public-project-phases", id] : null, () => readPublicProject<SalePhasesResponse>(id, "phases"), readOptions);
  const shared = useSWR(multichain ? ["public-project-supply", id] : null, () => readPublicProject<ProjectSupplyResponse>(id, "supply"), readOptions);
  const chains = useSWR(multichain ? ["public-chains"] : null, () => readPublicChains<ChainsResponse>(), { ...readOptions, refreshInterval: 0 });
  const [now] = useState(() => Date.now());
  // The project page is split into tabs: one short section at a time instead of a long one-pager.
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const fromHash = () => { const t = HASH_TAB[window.location.hash.slice(1)]; if (t) setTab(t); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const sharedSupply = shared.error ? undefined : shared.data;
  const infra = publicSale(p, state.error ? undefined : state.data, phases.error ? undefined : phases.data);
  const multichainSale = sharedSupply ? multichainSaleLimit(sharedSupply, now) : null;
  const supply = multichain ? (sharedSupply ? multichainState(sharedSupply) : undefined) : infra.supply;
  const view = multichain ? (sharedSupply ? phasedView(sharedSupply, now) : undefined) : infra.view;
  const reaedPrice = multichain ? null : infra.nativePrice;
  // A Coming soon project has nothing on sale and no buy path, whatever its supply says.
  const comingSoon = isComingSoon(p);
  const saleLimit = multichain ? (multichainSale ? multichainSale.limit : null) : infra.limit;
  const limit = comingSoon && saleLimit !== null ? 0n : saleLimit;
  const usdtPrice = multichain ? multichainSale?.current?.priceUsdtMicros ?? undefined : infra.usdtPrice;
  const networks = multichain && sharedSupply && chains.data && !chains.error ? multichainNetworks(sharedSupply, chains.data.chains) : undefined;
  const total = supply?.maxFractions ?? p?.maxFractions;
  const signIn = projectContributionPath(id);
  const documents = p?.media?.filter(m => m.mimeType === "application/pdf" && /^[a-zA-Z0-9]{32,120}$/.test(m.cid)) ?? [];
  const unavailable = project.error instanceof PublicProjectError && project.error.status === 404;
  const price = usdtPrice && /^\d+$/.test(usdtPrice) && BigInt(usdtPrice) > 0n ? BigInt(usdtPrice) : null;
  const available = limit !== null && limit > 0n ? limit : null;
  const images = p?.media?.filter(m => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid)) ?? [];
  const totalBlocks = total && /^\d+$/.test(total) ? BigInt(total) : null;
  const why = whyBuyFor(p?.id);
  const split = comingSoon ? null : limit;
  const picture = p ? PAGE_PICTURE[p.id] ?? (images[0] ? projectArtworkUrl(p.id, images[0].cid) : productForProject(p.id)?.image ?? null) : null;
  const body = <>
      <DataState publicView loading={project.isLoading} error={project.error} onRetry={() => void project.mutate()} />
      {!p && unavailable && <h1 className={simple.title}>Project unavailable</h1>}
      {p && <>
        <section className={simple.hero} aria-label="Project introduction">
          <div className={simple.heroCopy}>
            <Link className={simple.back} href={buy ? "/invest/explore" : "/#where"}>← All projects</Link>
            <h1 className={simple.title}>{p.title}</h1>
            <span className={simple.status}><i className={!comingSoon && available ? simple.live : ""} />{comingSoon ? COMING_SOON_LABEL : available ? `${seedLabel(view?.current?.name)} · open to whitelisted investors` : limit === null ? "Availability unverified" : "Purchases closed"}</span>
          </div>
          <div className="es-pp-nav" role="tablist" aria-label="Project sections">{TABS.filter(([t]) => t !== "docs" || why || networks?.length || documents.length || p.contractAddress).map(([t, label]) => <button type="button" role="tab" key={t} aria-selected={tab === t} className={t === "invest" ? "es-pp-nav-cta" : undefined} onClick={() => setTab(t)}>{t === "invest" && comingSoon ? "Coming soon" : label}{t === "invest" ? <span aria-hidden="true">→</span> : null}</button>)}</div>
        </section>
        <div className="es-pp-tab" hidden={tab !== "overview"}>
        {picture ? <figure className="es-pp-picture"><Image src={picture} alt={p.title} width={1200} height={560} unoptimized={picture.startsWith("/api/") || picture.endsWith(".svg")} loading="eager" /></figure> : null}
        <section className={`${simple.card} es-pp-text`} aria-label={`About ${p.title}`}>
          <p className={simple.lead}>{p.description || "Project information is temporarily unavailable."}</p>
        </section>


        {why?.pitch ? <section id="product" className={`${simple.card} ${simple.pitch}`} aria-label={`${p.title} project brief`}>
          <span className={simple.eyebrow}>Project brief</span>
          <h2>{why.pitch.headline}</h2>
          <p className={simple.pitchLine}>{why.pitch.line}</p>
          <ol className={simple.flow} aria-label="How value flows">{why.pitch.flow.map(step => <li key={step}>{step}</li>)}</ol>
        </section> : null}
        </div>

        {why ? <section id="why-buy" hidden={tab !== "why"} className={`${simple.card} ${simple.pitch}`} aria-label={`Why buy ${p.title}`}>
          <h2>Why buy {p.title}</h2>
          <ul className={simple.reasons}>{why.reasons.map((r, i) => <li key={r.title}><b>{String(i + 1).padStart(2, "0")}</b><strong>{r.title}</strong><span>{r.text}</span></li>)}</ul>
        </section> : null}

        <section id="invest" hidden={tab !== "invest"} className={simple.card} aria-label="Buy blocks">
          <h2>{comingSoon ? COMING_SOON_LABEL : "Buy blocks"}</h2>
          {!comingSoon && view?.current?.whitelist && <p className={simple.phase}>{seedLabel(view.current.name)} · Early access · Sign in to check early-access eligibility.</p>}
          {comingSoon ? <p className={simple.notice}>{COMING_SOON_NOTICE}</p> : price && available ? <BlockCalculator id={p.id} price={price} reaedPrice={reaedPrice} available={available} totalBlocks={totalBlocks} minimum={minimumBlocks(p)} buy={buy} /> : <>{price || reaedPrice ? <div className="es-pp-price"><span>Price per block</span><strong>{price ? `${units(price.toString(), 6)} USDT` : "—"}</strong>{reaedPrice ? <small>or {units(reaedPrice, 18)} reAED</small> : null}</div> : null}<p className={simple.notice}>{limit === null ? "Checking what is on sale…" : "Purchases are not open right now. Please check back soon."}</p>{buy ? null : <Link className={`iv-button iv-primary ${simple.cta}`} href={signIn} prefetch={false}>Invest now<span aria-hidden="true">→</span></Link>}</>}
        </section>

        {why ? <section id="more" hidden={tab !== "docs"} className={`${simple.card} ${simple.pitch}`} aria-label={`More about ${p.title}`}>
          {why.pitch ? <><h2>Key points</h2><ul className={simple.points}>{why.pitch.points.map(pt => <li key={pt.title}><strong>{pt.title}</strong><span>{pt.text}</span></li>)}</ul></> : null}
          <h3>What it does</h3>
          <ul className={simple.details}>{why.details.map(d => <li key={d.title}><strong>{d.title}</strong><span>{d.text}</span></li>)}</ul>
        </section> : null}
        {(networks?.length || documents.length || p.contractAddress) ? <section id="documents" hidden={tab !== "docs"} className={simple.card} aria-label="Contracts and documents">
          <h2>Contracts and documents</h2>
          {!networks && p.contractAddress && <div className={simple.contract}><span>INFRA network</span><code>{p.contractAddress}</code></div>}
          {networks?.map(n => <div className={simple.contract} key={n.chainId}><span>{n.name}</span><code>{n.contract ?? "—"}</code>{n.explorerUrl && <a href={n.explorerUrl} target="_blank" rel="noopener noreferrer">View <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>}</div>)}
          {documents.map(m => <a className={simple.doc} href={publicIpfsUrl(m.cid)} target="_blank" rel="noopener noreferrer" key={m.cid}>{m.filename} <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>)}
        </section> : null}
        {tab !== "invest" ? <div className="es-pp-next"><button type="button" className="iv-button iv-primary" onClick={() => setTab("invest")}>{comingSoon ? COMING_SOON_LABEL : "Invest now"}<span aria-hidden="true">→</span></button></div> : null}
      </>}
  </>;
  if (buy) return <div className={`iv-public-project iv-dashboard-project ${simple.page}`}><div className={simple.main}>{body}</div></div>;
  return <div className={`investor-app iv-product iv-public-project ${styles.publicPage} ${simple.page}`}><div className={`iv-frame ${styles.publicFrame}`}>
    <header className={`iv-header iv-public-header ${styles.publicHeader}`}><Link href="/" aria-label="Exclusive Seed website"><InvestorLogo /></Link><nav aria-label="Project navigation"><a href="#overview">Overview</a><a href="#why-buy">Why buy</a><a href="#invest">Buy shares</a></nav><Link className="iv-button iv-primary" href={signIn} prefetch={false}>Invest now</Link></header>
    <main className={simple.main}>{body}</main>
  </div></div>;
}

type Tab = "overview" | "why" | "invest" | "docs";
const TABS: [Tab, string][] = [["overview", "Overview"], ["why", "Why buy"], ["invest", "Invest now"], ["docs", "More details"]];
const HASH_TAB: Record<string, Tab> = { overview: "overview", product: "overview", "why-buy": "why", invest: "invest", documents: "docs", more: "docs" };

/** The current round is the Private Seed; the platform names its phase "Seed". */
export function seedLabel(name?: string | null) { return !name || /^seed$/i.test(name) ? "Private Seed" : name; }
function formatCount(value: bigint) { return value.toLocaleString("en-US"); }
function pctOf(part: bigint, total: bigint) { return total > 0n ? `${(Number((part * 1000n) / total) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 })}%` : "—"; }
/** Pictures chosen for the project page where the uploaded artwork does not show what the product is. */
const PAGE_PICTURE: Record<string, string> = PROJECT_PICTURE;

/** Price per block, how many blocks, the total, then add to cart (payment happens in the cart). */
function BlockCalculator({ id, price, reaedPrice, available, totalBlocks, minimum, buy }: { id: string; price: bigint; reaedPrice?: string | null; available: bigint; totalBlocks: bigint | null; minimum: number; buy?: DashboardBuy }) {
  const max = available > 100000n ? 100000 : Number(available);
  const min = Math.min(Math.max(1, minimum), max);
  const [ownQty, setOwnQty] = useState(min);
  const qty = buy ? Math.min(max, Math.max(min, buy.qty || min)) : ownQty;
  const set = (n: number) => { const next = Math.min(max, Math.max(min, Math.floor(n) || min)); if (buy) buy.onQty(next); else setOwnQty(next); };
  const usd = (n: number) => units((price * BigInt(n)).toString(), 6);
  const picks = [1, 2, 5, 10, 20, 50].map(k => k * min).filter((n, i, all) => n <= max && all.indexOf(n) === i);
  const href = `/invest?next=${encodeURIComponent(`/invest/products/${id}?qty=${qty}#invest`)}`;
  return <div className={simple.calc}>
    <div className="es-pp-price"><span>Price per block</span><strong>{usd(1)} USDT</strong>{reaedPrice ? <small>or {units(reaedPrice, 18)} reAED</small> : null}{min > 1 ? <small>Minimum {min} blocks</small> : null}</div>
    {totalBlocks && totalBlocks > 0n ? (() => { const sold = totalBlocks - available; const soldPct = Number((sold * 1000n) / totalBlocks) / 10; return <div className="es-alloc" aria-label="Share allocation">
      <div className="es-alloc-bar" role="img" aria-label={`${formatCount(sold)} sold out, ${formatCount(available)} on sale now, of ${formatCount(totalBlocks)} blocks`}>
        <span className="es-alloc-sold" style={{ width: `${Math.min(97, Math.max(3, soldPct))}%` }}><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1Zm2 0h6V7a3 3 0 0 0-6 0v3Z" /></svg><b>Sold out · {formatCount(sold)}</b></span>
        <span className="es-alloc-open"><b>On sale · {formatCount(available)}</b></span>
      </div>
      <div className="es-alloc-key"><span><i className="is-sold" />Sold out {formatCount(sold)} · {soldPct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%</span><span><i />On sale now {formatCount(available)}</span><span className="es-alloc-total">{formatCount(totalBlocks)} blocks in total</span></div>
    </div>; })() : null}
    <h3 className={simple.pickTitle}>How many blocks do you want?</h3>
    <div className={simple.picks} role="group" aria-label="Choose number of blocks">
      {picks.map(n => <button type="button" key={n} aria-pressed={qty === n} className={qty === n ? simple.on : ""} onClick={() => set(n)}><strong>{n} block{n === 1 ? "" : "s"}</strong><span>{usd(n)} USDT</span></button>)}
    </div>
    <div className={simple.stepper}><button type="button" aria-label="Fewer blocks" onClick={() => set(qty - 1)} disabled={qty <= min}>−</button><input inputMode="numeric" aria-label="Number of blocks" value={qty} onChange={e => set(Number(e.target.value.replace(/\D/g, "")))} /><button type="button" aria-label="More blocks" onClick={() => set(qty + 1)} disabled={qty >= max}>+</button><span>of {formatCount(available)} available</span></div>
    <div className="es-pp-total" aria-live="polite"><span>Total</span><strong>{usd(qty)} USDT</strong><small>{qty} × {usd(1)} USDT</small></div>
    {buy ? buy.panel : <Link className={`iv-button iv-primary ${simple.cta}`} href={href} prefetch={false}>Invest now<span aria-hidden="true">→</span></Link>}
    <p className={simple.fine}>Open to whitelisted (HNI) investors with approved KYC. No funds move until you approve in reID. Returns are not guaranteed.</p>
  </div>;
}

export function PublicProject({ id, initialProject }: { id: string; initialProject?: Project }) { return <ActionFeedbackProvider><ProjectPage id={id} initialProject={initialProject} /></ActionFeedbackProvider>; }
/** The decided project page inside the dashboard (no public header); the calculator buys for real. */
export function DashboardProjectStory({ id, buy }: { id: string; buy: DashboardBuy }) { return <ProjectPage id={id} buy={buy} />; }
