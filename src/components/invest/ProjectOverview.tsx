import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChartNoAxesCombined, Check, ChevronLeft, Grid2X2, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import type { SalePhasesResponse } from "@/lib/platform/api.generated";
import type { Project, ProjectState, RewardView } from "@/lib/platform/types";
import { units } from "@/lib/platform/money";
import type { AssetTotals } from "@/lib/platform/valuation";
import { projectArtworkUrl } from "@/lib/platform/media";
import { projectContributionPath } from "@/lib/platform/public-project";
import { COMING_SOON_LABEL, isComingSoon } from "@/lib/platform/portal";
import { CopyButton, DataState } from "./InvestorUI";
import { ProjectAllocation } from "./ProjectAllocation";
import { ProjectWhyBuy } from "./ProjectWhyBuy";
import { whyBuyFor } from "@/data/project-why-buy";
import styles from "./ProjectOverviewDesign.module.css";
export { SupplyTiles } from "./SupplyTiles";

export type ProjectNetwork = { chainId: number; name: string; nativeSymbol: string; contract: string | null; explorerUrl: string | null };
export type ProjectOverviewResource<T> = { data?: T; error?: unknown; isLoading?: boolean; mutate: () => unknown };
export type ProjectOverviewProps = {
  project: ProjectOverviewResource<Project>;
  state: ProjectOverviewResource<ProjectState>;
  revenue: ProjectOverviewResource<RewardView>;
  saleLimit: bigint | null;
  supplyTotal?: string;
  nativePrice?: string | null;
  usdtPrice?: string;
  issuedPercent: string;
  view?: Extract<SalePhasesResponse, { mode: "phased" }>;
  yourShares?: string;
  claimTotals?: AssetTotals | null;
  ownsShares?: boolean;
  publicView?: boolean;
  allocationLoading?: boolean;
  networks?: ProjectNetwork[];
};
const validAtomic = (value: string | null | undefined): value is string => typeof value === "string" && /^[0-9]+$/.test(value);
const amount = (value: string | null | undefined, places: number) => validAtomic(value) ? units(value, places) : "—";
function barHeight(value: string | undefined, total: string | undefined): string {
  if (!validAtomic(value) || !validAtomic(total) || BigInt(total) === 0n || BigInt(value) > BigInt(total)) return "0%";
  const hundredths = BigInt(value) * 10000n / BigInt(total);
  return `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}%`;
}
function IconBox({ children, className = "" }: { children: ReactNode; className?: string }) { return <span className={`${styles.icon} ${className}`}>{children}</span>; }
function NetworkContracts({ networks }: { networks: ProjectNetwork[] }) {
  return <section className={`${styles.card} ${styles.contract}`} aria-label="Project contracts on each network"><div className={styles.contractHeading}><IconBox><ShieldCheck size={23} aria-hidden="true" /></IconBox><div><span className={styles.label}>Project contracts</span><p>One project and one share supply, sold on each network below. Verify each contract on its explorer.</p></div></div>{networks.map(network => <div key={network.chainId}><div className={styles.contractField}><span>{network.name}</span><code>{network.contract || "Unavailable"}</code></div>{network.contract ? <div className={styles.contractActions}><CopyButton value={network.contract} />{network.explorerUrl ? <a href={network.explorerUrl} target="_blank" rel="noopener noreferrer">View contract<ArrowUpRight size={17} aria-hidden="true" /></a> : null}</div> : null}</div>)}</section>;
}

/** Presentation shared by public and signed-in pages; personal values never enter anonymous reads. */
export function ProjectOverview({ project, state, saleLimit, supplyTotal, nativePrice, usdtPrice, view, yourShares: personalShares = "—", ownsShares = false, publicView = false, allocationLoading = false, networks }: ProjectOverviewProps) {
  const coins = networks ? [...new Set(networks.map(network => network.nativeSymbol))].join(" · ") : "";
  const p = project.error ? undefined : project.data;
  const supply = state.error ? undefined : state.data;
  const yourShares = publicView ? "Sign in to view" : personalShares;
  const images = p?.media?.filter(media => media.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(media.cid)) || [];
  // A Coming soon project has no shares on sale and no buy path, whatever its supply says.
  const comingSoon = isComingSoon(p);
  const onSale = comingSoon ? undefined : saleLimit?.toString();
  const saleAvailable = !comingSoon && saleLimit !== null && saleLimit > 0n;
  const total = supplyTotal || p?.maxFractions;
  const signInHref = p ? projectContributionPath(p.id) : "/invest";
  const contributeHref = publicView ? signInHref : "#invest";
  const pricingFacts = [
    { Icon: Check, title: "Clear pricing", text: "See the exact quote before you buy." },
    { Icon: Grid2X2, title: "Whole shares", text: "Choose a quantity that fits your investment." },
    { Icon: ChartNoAxesCombined, title: "Future returns", text: "Project value and indicative yield do not guarantee a return." },
  ];
  return <div className={styles.overview}>
    <section className={styles.hero} aria-label="Project introduction">
      <div className={styles.heroCopy}>
        <Link className={styles.back} href={publicView ? "/#where" : "/invest/explore"}><ChevronLeft size={14} aria-hidden="true" />All products</Link>
        <div className={styles.badges}><span className={styles.availability}><i className={saleAvailable ? styles.liveDot : ""} />{p ? comingSoon ? COMING_SOON_LABEL : saleAvailable ? "Open to whitelisted investors" : saleLimit === null ? "Availability unverified" : "Purchases closed" : "Project unavailable"}</span>{!publicView && ownsShares ? <span className={styles.availability}>You own {yourShares} shares</span> : null}</div>
        <h2>{p?.title || "Project details"}</h2>
        <p>{p?.description || "Project information is temporarily unavailable. Please try again shortly."}</p>
        <div className={styles.chips}><span>FRACTIONAL OWNERSHIP</span><span>{networks ? `${networks.length} ${networks.length === 1 ? "NETWORK" : "NETWORKS"}` : "INFRA NETWORK"}</span><span>WALLET APPROVAL</span></div>
      </div>
      <div className={styles.stage}><figure className={styles.shot}>{images[0] ? <Image src={projectArtworkUrl(p!.id, images[0].cid)} alt={p?.title || "Project image"} width={600} height={650} unoptimized loading="eager" /> : <div className={styles.imageEmpty}><Grid2X2 size={42} aria-hidden="true" /><span>Project image not supplied</span></div>}<figcaption><i />{comingSoon ? COMING_SOON_LABEL.toUpperCase() : saleLimit !== null ? `${amount(saleLimit.toString(), 0)} SHARES ON SALE` : "AVAILABILITY UNAVAILABLE"}</figcaption></figure></div>
    </section>

    <section className={`${styles.card} ${styles.showcase}`} aria-label="Share pricing">
      <div className={styles.pricingCopy}><span className={styles.label}>Share pricing</span><h2><em>{amount(usdtPrice, 6)}</em> USDT per share</h2><div className={styles.factList}>{pricingFacts.map(({ Icon, title, text }) => <div key={title}><IconBox><Icon size={18} aria-hidden="true" /></IconBox><p><strong>{title}</strong><span>{text}</span></p></div>)}</div></div>
      <div className={styles.pricingStage}>
        <div className={styles.pricingGlow} aria-hidden="true" />
        <div className={styles.availableFloat}><span className={styles.miniRing} aria-hidden="true" /><div><strong>{amount(onSale, 0)}</strong><small>On sale now</small></div></div>
        <div className={styles.priceCard}><span className={styles.label}>Price per share</span><p className={styles.personal}>Your shares · <b>{yourShares}</b></p><div className={styles.prices}>{networks ? <><div><small>Pay with USDT</small><strong>{amount(usdtPrice, 6)}</strong><small>USDT</small></div><div><small>Or the network coin</small><strong>{coins || "—"}</strong><small>At the live rate</small></div></> : <><div><small>Pay with reAED</small><strong>{amount(nativePrice, 18)}</strong><small>reAED</small></div><div><small>Or pay with USDT</small><strong>{amount(usdtPrice, 6)}</strong><small>USDT</small></div></>}</div><div className={styles.chartBars}>{[[total, "Maximum shares"], [supply?.totalSupply, "Issued shares"], [onSale, "On sale now"]].map(([value, label]) => <div key={label}><div className={styles.barTrack}><i style={{ height: barHeight(value, total) }} /></div><small>{label}</small><strong>{amount(value, 0)}</strong></div>)}</div></div>
        <div className={styles.rateCard}><strong>{networks ? "Live exchange rate" : "Fixed exchange rate"}</strong><svg viewBox="0 0 160 50" aria-hidden="true"><path d="M0 25 H160 V50 H0Z" fill="#eaf2ff" /><path d="M0 25 H160" stroke="#a6b8ff" strokeWidth="2" /><circle cx="110" cy="25" r="4" fill="white" stroke="#7b91ff" strokeWidth="2" /></svg><span>{networks ? "Coins are priced when you buy" : "1 USDT = 3.6 reAED"}</span></div>
        <div className={styles.issuedFloat}><span aria-hidden="true"><Check size={18} /></span><div><small>Issued shares</small><strong>{amount(supply?.totalSupply, 0)} issued</strong></div></div>
      </div>
    </section>

    {p && whyBuyFor(p.id) ? <ProjectWhyBuy title={p.title} content={whyBuyFor(p.id)!} /> : null}

    <section className={`${styles.card} ${styles.allocation}`} aria-label="Project share allocation"><ProjectAllocation total={supplyTotal} issued={supply?.totalSupply} remaining={supply?.remainingSupply} phased={!!p?.businessOpportunity || !!networks} view={view} saleLimit={comingSoon && saleLimit !== null ? 0n : saleLimit} comingSoon={comingSoon} loading={state.isLoading || allocationLoading} publicView={publicView} contributionHref={contributeHref} /><DataState publicView={publicView} error={state.error} onRetry={() => void state.mutate()} /></section>

    {networks ? <NetworkContracts networks={networks} /> : <section className={`${styles.card} ${styles.contract}`} aria-label="Project contract on INFRA"><div className={styles.contractHeading}><IconBox><ShieldCheck size={23} aria-hidden="true" /></IconBox><div><span className={styles.label}>Project contract on INFRA</span><p>Verify the project’s ownership and revenue transactions on the INFRA explorer.</p></div></div><div className={styles.contractField}><span>INFRA</span><code>{p?.contractAddress || "Unavailable"}</code></div>{p?.contractAddress ? <div className={styles.contractActions}><CopyButton value={p.contractAddress} /><a href={`https://uat.scan.infraworld.org/address/${p.contractAddress}`} target="_blank" rel="noopener noreferrer">View contract<ArrowUpRight size={17} aria-hidden="true" /></a></div> : null}</section>}
  </div>;
}
