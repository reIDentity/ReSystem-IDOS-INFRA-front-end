"use client";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { ChainsResponse, ProjectSupplyResponse, SalePhasesResponse } from "@/lib/platform/api.generated";
import type { Project, ProjectState } from "@/lib/platform/types";
import { percentage } from "@/lib/platform/money";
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
import styles from "./ProjectPageDesign.module.css";

const readOptions = { shouldRetryOnError: false, refreshInterval: 30000 };
function ProjectPage({ id, initialProject }: { id: string; initialProject?: Project }) {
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
  const issued = supply && total ? percentage(supply.totalSupply, total) : "—";
  const documents = p?.media?.filter(m => m.mimeType === "application/pdf" && /^[a-zA-Z0-9]{32,120}$/.test(m.cid)) ?? [];
  const unavailable = project.error instanceof PublicProjectError && project.error.status === 404;
  const price = usdtPrice && /^\d+$/.test(usdtPrice) && BigInt(usdtPrice) > 0n ? BigInt(usdtPrice) : null;
  const available = limit !== null && limit > 0n ? limit : null;
  const images = p?.media?.filter(m => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid)) ?? [];
  const totalBlocks = total && /^\d+$/.test(total) ? BigInt(total) : null;
  const taken = totalBlocks !== null && available !== null ? totalBlocks - available : null;
  const why = whyBuyFor(p?.id);
  return <div className={`investor-app iv-product iv-public-project ${styles.publicPage} ${simple.page}`}><div className={`iv-frame ${styles.publicFrame}`}>
    <header className={`iv-header iv-public-header ${styles.publicHeader}`}><Link href="/" aria-label="Exclusive Seed website"><InvestorLogo /></Link><nav aria-label="Project navigation"><Link href="/#where">Products</Link><a href="#why-buy">Why buy</a><a href="#invest">Invest</a></nav><Link className="iv-button iv-primary" href={signIn} prefetch={false}>Invest with reID</Link></header>
    <main className={simple.main}>
      <DataState publicView loading={project.isLoading} error={project.error} onRetry={() => void project.mutate()} />
      {!p && unavailable && <h1 className={simple.title}>Project unavailable</h1>}
      {p && <>
        <section className={simple.hero} aria-label="Project introduction">
          <div className={simple.heroCopy}>
            <Link className={simple.back} href="/#where">← All products</Link>
            <span className={simple.status}><i className={!comingSoon && available ? simple.live : ""} />{comingSoon ? COMING_SOON_LABEL : available ? "Open for investment" : limit === null ? "Availability unverified" : "Purchases closed"}</span>
            <h1 className={simple.title}>{p.title}</h1>
            <p className={simple.lead}>{p.description || "Project information is temporarily unavailable."}</p>
            <dl className={simple.facts}>
              <div><dt>Price</dt><dd>{price ? `${units(price.toString(), 6)} USDT per share` : "—"}{reaedPrice ? <small className={simple.alt}>or {units(reaedPrice, 18)} reAED</small> : null}</dd></div>
              <div><dt>{comingSoon ? "Status" : "On sale now"}</dt><dd>{comingSoon ? "COMING SOON" : available ? `${formatCount(available)} SHARES ON SALE` : "—"}</dd></div>
              <div><dt>Total shares</dt><dd>{totalBlocks !== null ? formatCount(totalBlocks) : "—"}</dd></div>
              <div><dt>Income</dt><dd>From 20 Feb 2027 · lifelong</dd></div>
            </dl>
          </div>
          {images[0] && <figure className={simple.art}><Image src={projectArtworkUrl(p.id, images[0].cid)} alt={p.title} width={520} height={420} unoptimized loading="eager" /></figure>}
        </section>

        <section id="invest" className={simple.card} aria-label="Choose your blocks">
          <h2>Choose your blocks</h2>
          {!comingSoon && view?.current && <p className={simple.phase}>{view.current.name} · {view.current.whitelist ? "Early access · Sign in to check early-access eligibility." : "Open to all investors."}</p>}
          {comingSoon ? <p className={simple.notice}>{COMING_SOON_NOTICE}</p> : price && available ? <BlockCalculator id={p.id} price={price} available={available} totalBlocks={totalBlocks} minimum={minimumBlocks(p)} /> : <><p className={simple.notice}>{limit === null ? "Checking what is on sale…" : "Purchases are not open right now. Please check back soon."}</p><Link className={`iv-button iv-primary ${simple.cta}`} href={signIn} prefetch={false}>Connect with reID to invest<span aria-hidden="true">→</span></Link></>}
        </section>

        {why && <section id="why-buy" className={simple.card} aria-label={`Why buy ${p.title}`}>
          <span className={simple.eyebrow}>{why.tagline}</span>
          <h2>Why buy {p.title}</h2>
          <ul className={simple.reasons}>{why.reasons.map((r, i) => <li key={r.title}><b>{String(i + 1).padStart(2, "0")}</b><strong>{r.title}</strong><span>{r.text}</span></li>)}</ul>
          <h3>What it does</h3>
          <ul className={simple.details}>{why.details.map(d => <li key={d.title}><strong>{d.title}</strong><span>{d.text}</span></li>)}</ul>
        </section>}

        {totalBlocks !== null && totalBlocks > 0n && available !== null && taken !== null && <section className={simple.card} aria-label="Share allocation">
          <h2>Share allocation</h2>
          <div className={simple.bar} role="img" aria-label={`${formatCount(available)} of ${formatCount(totalBlocks)} shares on sale now`}><i style={{ width: `${Number((taken * 1000n) / totalBlocks) / 10}%` }} /><span style={{ width: `${Number((available * 1000n) / totalBlocks) / 10}%` }} /></div>
          <div className={simple.legend}><span><i className={simple.keyTaken} />Allocated · {formatCount(taken)}</span><span><i className={simple.keyOpen} />On sale now · {formatCount(available)}</span><span>Issued so far · {supply?.totalSupply ? formatCount(BigInt(supply.totalSupply)) : "—"} ({issued})</span></div>
        </section>}

        {(networks?.length || documents.length || p.contractAddress) ? <details className={simple.card}>
          <summary>Contracts and documents</summary>
          {!networks && p.contractAddress && <div className={simple.contract}><span>INFRA network</span><code>{p.contractAddress}</code></div>}
          {networks?.map(n => <div className={simple.contract} key={n.chainId}><span>{n.name}</span><code>{n.contract ?? "—"}</code>{n.explorerUrl && <a href={n.explorerUrl} target="_blank" rel="noopener noreferrer">View ↗</a>}</div>)}
          {documents.map(m => <a className={simple.doc} href={publicIpfsUrl(m.cid)} target="_blank" rel="noopener noreferrer" key={m.cid}>{m.filename} ↗</a>)}
        </details> : null}
      </>}
    </main>
  </div></div>;
}

function formatCount(value: bigint) { return value.toLocaleString("en-US"); }

/** Tap a block to choose how many to buy; the total updates live. Up to 20 tiles, with a stepper for more. */
function BlockCalculator({ id, price, available, totalBlocks, minimum }: { id: string; price: bigint; available: bigint; totalBlocks: bigint | null; minimum: number }) {
  const max = available > 100000n ? 100000 : Number(available);
  const min = Math.min(Math.max(1, minimum), max);
  const [qty, setQty] = useState(min);
  const tiles = Math.min(20, max);
  const set = (n: number) => setQty(Math.min(max, Math.max(min, Math.floor(n) || min)));
  const totalUsdt = units((price * BigInt(qty)).toString(), 6);
  const share = totalBlocks && totalBlocks > 0n ? `${(Number((BigInt(qty) * 100000n) / totalBlocks) / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 })}%` : "—";
  const href = `/invest?next=${encodeURIComponent(`/invest/products/${id}?qty=${qty}#invest`)}`;
  return <div className={simple.calc}>
    <p className={simple.hint}>Tap a block to choose how many you want. Each block is one share at {units(price.toString(), 6)} USDT.{min > 1 ? <b> Minimum {min} blocks.</b> : null}</p>
    <div className={simple.tiles} role="group" aria-label="Choose number of blocks">
      {Array.from({ length: tiles }, (_, i) => <button type="button" key={i} aria-label={`${i + 1} block${i ? "s" : ""}`} aria-pressed={i < qty} disabled={i + 1 < min} className={i + 1 < min ? simple.locked : i < qty ? simple.on : ""} onClick={() => set(i + 1)}>{i + 1}</button>)}
    </div>
    <div className={simple.stepper}><button type="button" aria-label="Fewer blocks" onClick={() => set(qty - 1)} disabled={qty <= min}>−</button><input inputMode="numeric" aria-label="Number of blocks" value={qty} onChange={e => set(Number(e.target.value.replace(/\D/g, "")))} /><button type="button" aria-label="More blocks" onClick={() => set(qty + 1)} disabled={qty >= max}>+</button><span>of {formatCount(available)} on sale</span></div>
    <div className={simple.summary} aria-live="polite">
      <div><span>You pay</span><strong>{totalUsdt} USDT</strong><small>{qty} × {units(price.toString(), 6)} USDT · or BNB, ETH, TRX at the live rate</small></div>
      <div><span>You own</span><strong>{qty} block{qty === 1 ? "" : "s"}</strong><small>{share} of all shares</small></div>
      <div><span>Income</span><strong>From 20 Feb 2027</strong><small>Lifelong, across the full ecosystem</small></div>
    </div>
    <Link className={`iv-button iv-primary ${simple.cta}`} href={href} prefetch={false}>Connect with reID to invest<span aria-hidden="true">→</span></Link>
    <p className={simple.fine}>No funds move until you approve in reID. Returns are not guaranteed.</p>
  </div>;
}

export function PublicProject({ id, initialProject }: { id: string; initialProject?: Project }) { return <ActionFeedbackProvider><ProjectPage id={id} initialProject={initialProject} /></ActionFeedbackProvider>; }
