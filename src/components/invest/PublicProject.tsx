"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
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
  const body = <>
      <DataState publicView loading={project.isLoading} error={project.error} onRetry={() => void project.mutate()} />
      {!p && unavailable && <h1 className={simple.title}>Project unavailable</h1>}
      {p && <>
        <section className={simple.hero} aria-label="Project introduction">
          <div className={simple.heroCopy}>
            <Link className={simple.back} href={buy ? "/invest/home" : "/#where"}>← All products</Link>
            <span className={simple.status}><i className={!comingSoon && available ? simple.live : ""} />{comingSoon ? COMING_SOON_LABEL : available ? "Open to whitelisted investors" : limit === null ? "Availability unverified" : "Purchases closed"}</span>
            <h1 className={simple.title}>{p.title}</h1>
            <p className={simple.lead}>{p.description || "Project information is temporarily unavailable."}</p>
            <dl className={simple.facts}>
              <div><dt>Price</dt><dd>{price ? `${units(price.toString(), 6)} USDT per share` : "—"}{reaedPrice ? <small className={simple.alt}>or {units(reaedPrice, 18)} reAED</small> : null}</dd></div>
              <div><dt>{comingSoon ? "Status" : "On sale now"}</dt><dd>{comingSoon ? "COMING SOON" : available ? `${formatCount(available)} SHARES ON SALE` : "—"}</dd></div>
              <div><dt>Valuation</dt><dd>{price && totalBlocks !== null ? `${units((price * totalBlocks).toString(), 6)} USD` : "—"}<small className={simple.alt}>{totalBlocks !== null ? `${formatCount(totalBlocks)} blocks in total` : ""}</small></dd></div>
              <div><dt>Income</dt><dd>From 20 Feb 2027 · lifelong</dd></div>
            </dl>
          </div>
          {images[0] && <figure className={simple.art}><Image src={projectArtworkUrl(p.id, images[0].cid)} alt={p.title} width={520} height={420} unoptimized loading="eager" /></figure>}
        </section>

        {why?.pitch && <section id="product" className={`${simple.card} ${simple.pitch}`} aria-label={`About ${p.title}`}>
          <span className={simple.eyebrow}>Product · {p.title}</span>
          <h2>{why.pitch.headline}</h2>
          <p className={simple.pitchLine}>{why.pitch.line}</p>
          <ol className={simple.flow} aria-label="How value flows">{why.pitch.flow.map(step => <li key={step}>{step}</li>)}</ol>
          <ul className={simple.points}>{why.pitch.points.map(pt => <li key={pt.title}><strong>{pt.title}</strong><span>{pt.text}</span></li>)}</ul>
          {why.pitch.chips?.map(group => <div className={simple.chips} key={group.label}><span>{group.label}</span>{group.items.map(item => <b key={item}>{item}</b>)}</div>)}
        </section>}

        <section id="invest" className={simple.card} aria-label="Choose your blocks">
          <h2>{comingSoon ? COMING_SOON_LABEL : "Choose your blocks"}</h2>
          {!comingSoon && view?.current?.whitelist && <p className={simple.phase}>{view.current.name} · Early access · Sign in to check early-access eligibility.</p>}
          {comingSoon ? <p className={simple.notice}>{COMING_SOON_NOTICE}</p> : price && available ? <BlockCalculator id={p.id} price={price} available={available} totalBlocks={totalBlocks} minimum={minimumBlocks(p)} phase={view?.current?.name} buy={buy} /> : <><p className={simple.notice}>{limit === null ? "Checking what is on sale…" : "Purchases are not open right now. Please check back soon."}</p>{buy ? null : <Link className={`iv-button iv-primary ${simple.cta}`} href={signIn} prefetch={false}>Invest now<span aria-hidden="true">→</span></Link>}</>}
        </section>

        {why && <section id="why-buy" className={simple.card} aria-label={`Why buy ${p.title}`}>
          <span className={simple.eyebrow}>{why.tagline}</span>
          <h2>Why buy {p.title}</h2>
          <ul className={simple.reasons}>{why.reasons.map((r, i) => <li key={r.title}><b>{String(i + 1).padStart(2, "0")}</b><strong>{r.title}</strong><span>{r.text}</span></li>)}</ul>
          <h3>What it does</h3>
          <ul className={simple.details}>{why.details.map(d => <li key={d.title}><strong>{d.title}</strong><span>{d.text}</span></li>)}</ul>
        </section>}


        {(networks?.length || documents.length || p.contractAddress) ? <details className={simple.card}>
          <summary>Contracts and documents</summary>
          {!networks && p.contractAddress && <div className={simple.contract}><span>INFRA network</span><code>{p.contractAddress}</code></div>}
          {networks?.map(n => <div className={simple.contract} key={n.chainId}><span>{n.name}</span><code>{n.contract ?? "—"}</code>{n.explorerUrl && <a href={n.explorerUrl} target="_blank" rel="noopener noreferrer">View <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>}</div>)}
          {documents.map(m => <a className={simple.doc} href={publicIpfsUrl(m.cid)} target="_blank" rel="noopener noreferrer" key={m.cid}>{m.filename} <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>)}
        </details> : null}
      </>}
  </>;
  if (buy) return <div className={`iv-public-project iv-dashboard-project ${simple.page}`}><div className={simple.main}>{body}</div></div>;
  return <div className={`investor-app iv-product iv-public-project ${styles.publicPage} ${simple.page}`}><div className={`iv-frame ${styles.publicFrame}`}>
    <header className={`iv-header iv-public-header ${styles.publicHeader}`}><Link href="/" aria-label="Exclusive Seed website"><InvestorLogo /></Link><nav aria-label="Project navigation"><a href="#product">Products</a><a href="#why-buy">Why buy</a><a href="#invest">Buy shares</a></nav><Link className="iv-button iv-primary" href={signIn} prefetch={false}>Invest now</Link></header>
    <main className={simple.main}>{body}</main>
  </div></div>;
}

function formatCount(value: bigint) { return value.toLocaleString("en-US"); }

/** The real supply as 20 tiles (5% each), the current phase, then the quantity picker starting at the project minimum. */
function BlockCalculator({ id, price, available, totalBlocks, minimum, phase, buy }: { id: string; price: bigint; available: bigint; totalBlocks: bigint | null; minimum: number; phase?: string; buy?: DashboardBuy }) {
  const max = available > 100000n ? 100000 : Number(available);
  const min = Math.min(Math.max(1, minimum), max);
  const [ownQty, setOwnQty] = useState(min);
  const qty = buy ? Math.min(max, Math.max(min, buy.qty || min)) : ownQty;
  const set = (n: number) => { const next = Math.min(max, Math.max(min, Math.floor(n) || min)); if (buy) buy.onQty(next); else setOwnQty(next); };
  const usd = (n: number) => units((price * BigInt(n)).toString(), 6);
  const picks = [1, 2, 4, 8, 20].map(k => k * min).filter((n, i, all) => n <= max && all.indexOf(n) === i);
  const sold = totalBlocks !== null ? totalBlocks - available : null;
  const openTiles = totalBlocks && totalBlocks > 0n ? Math.max(1, Math.round(Number((available * 20n * 100n) / totalBlocks) / 100)) : 20;
  const current = phase || "Seed";
  const share = totalBlocks && totalBlocks > 0n ? `${(Number((BigInt(qty) * 100000n) / totalBlocks) / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 })}%` : "—";
  const href = `/invest?next=${encodeURIComponent(`/invest/products/${id}?qty=${qty}#invest`)}`;
  return <div className={simple.calc}>
    {buy?.allocation ? <div className="iv-dash-alloc">{buy.allocation}</div> : <div className={simple.supply} aria-label="Share allocation">
      <div className={simple.supplyHead}><strong>Share allocation</strong><span>{totalBlocks !== null ? `${formatCount(totalBlocks)} blocks · 1 block = 1 share` : ""}</span></div>
      <div className={simple.map} role="img" aria-label={`${sold !== null ? formatCount(sold) : "—"} blocks sold out, ${formatCount(available)} on sale now`}>{Array.from({ length: 20 }, (_, i) => <i key={i} className={i >= 20 - openTiles ? simple.mapOpen : ""} />)}</div>
      <div className={simple.legend}><span><i className={simple.keyTaken} />Sold out · {sold !== null ? formatCount(sold) : "—"}</span><span><i className={simple.keyOpen} />{current} · on sale now · {formatCount(available)}</span><span>Each tile = 5%</span></div>
      <p className={simple.phaseNow}><strong>{current}</strong> · Open now to whitelisted investors</p></div>}
    <h3 className={simple.pickTitle}>How many blocks?</h3>
    <p className={simple.hint}>1 block = {usd(1)} USDT.{min > 1 ? <b> Minimum {min} blocks ({usd(min)} USDT).</b> : null}</p>
    <div className={simple.picks} role="group" aria-label="Choose number of blocks">
      {picks.map(n => <button type="button" key={n} aria-pressed={qty === n} className={qty === n ? simple.on : ""} onClick={() => set(n)}><strong>{n} block{n === 1 ? "" : "s"}</strong><span>{usd(n)} USDT</span></button>)}
    </div>
    <div className={simple.stepper}><button type="button" aria-label="Fewer blocks" onClick={() => set(qty - 1)} disabled={qty <= min}>−</button><input inputMode="numeric" aria-label="Number of blocks" value={qty} onChange={e => set(Number(e.target.value.replace(/\D/g, "")))} /><button type="button" aria-label="More blocks" onClick={() => set(qty + 1)} disabled={qty >= max}>+</button><span>of {formatCount(available)} on sale</span></div>
    <div className={simple.summary} aria-live="polite">
      <div><span>You pay</span><strong>{usd(qty)} USDT</strong><small>{qty} × {usd(1)} USDT · or BNB, ETH, TRX at the live rate</small></div>
      <div><span>You own</span><strong>{qty} block{qty === 1 ? "" : "s"}</strong><small>{share} of all shares</small></div>
      <div><span>Income</span><strong>From 20 Feb 2027</strong><small>Lifelong, across the full ecosystem</small></div>
    </div>
    {buy ? buy.panel : <Link className={`iv-button iv-primary ${simple.cta}`} href={href} prefetch={false}>Invest now<span aria-hidden="true">→</span></Link>}
    <p className={simple.fine}>{current} sale is open to whitelisted (HNI) investors with approved KYC. No funds move until you approve in reID. Returns are not guaranteed.</p>
  </div>;
}

export function PublicProject({ id, initialProject }: { id: string; initialProject?: Project }) { return <ActionFeedbackProvider><ProjectPage id={id} initialProject={initialProject} /></ActionFeedbackProvider>; }
/** The decided project page inside the dashboard (no public header); the calculator buys for real. */
export function DashboardProjectStory({ id, buy }: { id: string; buy: DashboardBuy }) { return <ProjectPage id={id} buy={buy} />; }
