"use client";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import { DashboardLanding } from "./DashboardLanding";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import useSWRInfinite from "swr/infinite";
import type { MultichainActivityResponse, MultichainPortfolioResponse, MultichainWalletResponse, ProjectPage } from "@/lib/platform/api.generated";
import { projectArtworkUrl } from "@/lib/platform/media";
import useSWR from "swr";
import { productForProject, products } from "@/data/products";
import { api } from "@/lib/platform/client";
import { units } from "@/lib/platform/money";
import { formatShares, totalShares, unitsPerBlockOf } from "@/lib/platform/portal";
import { CopyButton, DataState, InvestorShell, Modal, Panel, Tag } from "./InvestorUI";
import { MultichainReview, type Command } from "./MultichainProduct";
import { usePlatform, useResource } from "./PlatformProvider";
import { TokenLogo, WalletBlocks } from "./WalletBlocks";
import "./MultichainWallet.css";
import "./WalletBlocks.css";
import "./Dividends.css";

type Network = MultichainWalletResponse["networks"][number];
type Activity = MultichainActivityResponse["items"][number];
type Holding = MultichainPortfolioResponse["items"][number];

const NETWORKS = [
  { key: "bsc-testnet", name: "BNB Smart Chain Testnet", short: "BNB Smart Chain", usdt: "USDT (BEP-20)" },
  { key: "sepolia", name: "Ethereum Sepolia", short: "Ethereum", usdt: "USDT (ERC-20)" },
  { key: "tron-nile", name: "TRON Nile", short: "TRON", usdt: "USDT (TRC-20)" },
] as const;
const TYPES: Record<string, string> = {
  BUY: "Bought shares",
  APPROVE_USDT: "Allowed USDT",
  CLAIM: "Claimed revenue",
  TRANSFER_IN: "Shares received",
  TRANSFER_OUT: "Shares sent",
};
const STATUS_TONE: Record<string, string> = { confirmed: "green", pending: "blue", failed: "amber" };
const atomic = (value: string | null | undefined): value is string => typeof value === "string" && /^[0-9]+$/.test(value);
const networkName = (key: string) => NETWORKS.find((n) => n.key === key)?.name ?? key;
const amount = (value: string | null | undefined, decimals: number, symbol: string) => (atomic(value) ? `${units(value, decimals, Math.min(decimals, 6))} ${symbol}` : "—");
const usdtSix = (value: string | null | undefined, decimals: number) => {
  if (!atomic(value)) return null;
  return decimals >= 6 ? BigInt(value) / 10n ** BigInt(decimals - 6) : BigInt(value) * 10n ** BigInt(6 - decimals);
};

function ComingSoonRow({ what }: { what: string }) {
  return (
    <div className="iv-mcw-soon">
      <strong>INFRA</strong>
      <span>{what}</span>
      <Tag tone="neutral">Coming soon</Tag>
    </div>
  );
}

function AddressQr({ value, label }: { value: string; label: string }) {
  const [qr, setQr] = useState<{ value: string; data: string } | null>(null);
  useEffect(() => {
    let current = true;
    void import("qrcode")
      .then(({ toDataURL }) => toDataURL(value, { width: 240, margin: 2, errorCorrectionLevel: "M" }))
      .then((data) => {
        if (current) setQr({ value, data });
      })
      .catch(() => {
        if (current) setQr(null);
      });
    return () => {
      current = false;
    };
  }, [value]);
  return qr?.value === value ? (
    <Image className="iv-mcw-qr" src={qr.data} width={180} height={180} alt={label} unoptimized />
  ) : (
    <p role="status" className="iv-muted">Preparing QR code…</p>
  );
}

function useWallet() {
  return useResource<MultichainWalletResponse>("multichain/wallet", 30000);
}

function NetworkCard({ network }: { network: Network }) {
  const meta = NETWORKS.find((n) => n.key === network.network);
  return (
    <article className="iv-mcw-network">
      <header>
        <h3>{network.name}</h3>
        {network.status === "ok" ? <Tag tone="green">Live</Tag> : <Tag tone="amber">Unavailable</Tag>}
      </header>
      <dl>
        <div>
          <dt>USDT</dt>
          <dd>{amount(network.usdt.balanceAtomic, network.usdt.decimals, "USDT")}</dd>
        </div>
        <div>
          <dt>{network.native.symbol}</dt>
          <dd>{amount(network.native.balanceAtomic, network.native.decimals, network.native.symbol)}</dd>
        </div>
      </dl>
      <p className="iv-mcw-address mono">{network.address}</p>
      <div className="iv-action-row">
        <CopyButton value={network.address} />
        <a className="iv-button iv-small" href={network.explorerUrl} target="_blank" rel="noopener noreferrer">
          Explorer <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" />
        </a>
        <Link className="iv-button iv-small iv-primary" href={`/invest/deposit?network=${network.network}`}>
          Deposit
        </Link>
      </div>
      {network.status !== "ok" ? <p className="iv-muted">reID could not read this network right now. {meta ? `Your ${meta.short} balance` : "This balance"} is not included in the total.</p> : null}
    </article>
  );
}

function ShareThumb({ src, fallback, title }: { src: string | null; fallback: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  const shown = failed ? fallback : src;
  return <span className="iv-share-thumb">{shown ? <Image src={shown} alt="" width={112} height={112} unoptimized={shown.startsWith("/api/")} onError={() => setFailed(true)} /> : <span>{title.slice(0, 2).toUpperCase()}</span>}</span>;
}
const NET_COIN: Record<string, string> = { "bsc-testnet": "BNB", sepolia: "ETH", "tron-nile": "TRX" };
function SharesPanel({ holdings, loading, error, onRetry }: { holdings: Holding[]; loading: boolean; error: unknown; onRetry: () => void }) {
  const projects = useResource<ProjectPage>(holdings.length ? "projects" : null, 0);
  const catalogue = useSWR<{ items: { project: { id: string; media?: { cid: string; mimeType: string }[] } }[] }>(holdings.length ? "/api/public/catalogue" : null, (url: string) => fetch(url).then((r) => r.json()), { revalidateOnFocus: false });
  const art = (id: string, title: string) => {
    const media = projects.data?.items.find((p) => p.id === id)?.media ?? catalogue.data?.items?.find((row) => row.project.id === id)?.project.media;
    const image = media?.find((m) => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid));
    const brand = productForProject(id) ?? products.find((p) => p.name.toLowerCase() === title.toLowerCase());
    return { src: image ? projectArtworkUrl(id, image.cid, "icon") : brand?.image ?? null, fallback: brand?.image ?? null };
  };
  const total = holdings.reduce((sum, h) => sum + h.chains.reduce((s, c) => s + Number(formatShares(c.shares, unitsPerBlockOf(h)).replace(/,/g, "")) || 0, 0), 0);
  return (
    <Panel className="iv-shares-panel" title="Your shares" subtitle="Blocks you hold in each project">
      <DataState loading={loading} error={error} empty={!loading && !error && holdings.length === 0} onRetry={onRetry}>
        You don’t hold any shares yet. <Link href="/invest/home">See projects</Link>
      </DataState>
      {holdings.length ? (
        <>
          <div className="iv-shares-hero">
            <div><small>Blocks you own</small><strong>{total.toLocaleString("en-US")}</strong><span>in {holdings.length} {holdings.length === 1 ? "project" : "projects"} · Private Seed</span></div>
            <svg className="iv-shares-art" viewBox="0 0 120 80" aria-hidden="true">{[0, 1, 2].map(i => <g key={i} transform={`translate(${14 + i * 30},${34 - i * 10})`}><polygon points="0,10 18,0 36,10 18,20" fill="#93c5fd" opacity={0.9 - i * 0.15} /><polygon points="0,10 18,20 18,40 0,30" fill="#2563eb" opacity={0.9 - i * 0.15} /><polygon points="36,10 18,20 18,40 36,30" fill="#1d4ed8" opacity={0.9 - i * 0.15} /></g>)}</svg>
          </div>
          <ul className="iv-shares-list">
            {holdings.flatMap((h) =>
              h.chains.map((c) => {
                const pic = art(h.projectId, h.title);
                const count = formatShares(c.shares, unitsPerBlockOf(h));
                return (
                  <li key={`${h.projectId}-${c.chainId}`}>
                    <Link href={`/invest/products/${h.projectId}`} className="iv-share-card">
                      <ShareThumb src={pic.src} fallback={pic.fallback} title={h.title} />
                      <span className="iv-share-info"><strong>{h.title}</strong><small><TokenLogo symbol={NET_COIN[c.network] ?? "?"} />{networkName(c.network)}</small></span>
                      <span className="iv-share-count"><b>{count}</b><small>{count === "1" ? "block" : "blocks"}</small></span><span className="iv-share-go" aria-hidden="true">›</span>
                    </Link>
                  </li>
                );
              }),
            )}
          </ul>
          <div className="iv-shares-foot"><Link className="iv-button" href="/invest/portfolio">My portfolio</Link><Link className="iv-button iv-primary" href="/invest/projects">+ Buy more blocks</Link></div>
        </>
      ) : null}
    </Panel>
  );
}

export function MultichainWallet({ page = "wallet" }: { page?: "wallet" | "holdings" } = {}) {
  const wallet = useWallet();
  const w = wallet.error ? undefined : wallet.data;
  return (
    <InvestorShell page={page} title="Wallet" subtitle="Your reID wallet on BNB Smart Chain, Ethereum and TRON">
      <DataState loading={wallet.isLoading} error={wallet.error} onRetry={() => void wallet.mutate()} />
      {w ? (
        <>
          <WalletBlocks wallet={w} />
          <ComingSoonRow what="INFRA wallet balances will appear here when INFRA launches." />
        </>
      ) : null}
      <ActivityPanel />
    </InvestorShell>
  );
}

/** My dashboard: the shares you own on each network (the site Wallet keeps coins and activity). */
export function MyShares() {
  const portfolio = useResource<MultichainPortfolioResponse>("multichain/portfolio", 30000);
  const holdings = portfolio.error ? [] : (portfolio.data?.items ?? []);
  return (
    <InvestorShell page="holdings" title="Wallet" subtitle="Your shares wallet: the blocks you own on each network">
      <SharesPanel holdings={holdings} loading={portfolio.isLoading} error={portfolio.error} onRetry={() => void portfolio.mutate()} />
    </InvestorShell>
  );
}

const DEPOSIT_HINTS: Record<string, string> = {
  "tron-nile": "Lowest fees · supported by most exchanges",
  "bsc-testnet": "Low fees",
  sepolia: "Highest fees",
};
const DEPOSIT_ORDER = ["tron-nile", "bsc-testnet", "sepolia"];

export function MultichainDeposit() {
  const params = useSearchParams();
  const wallet = useWallet();
  const w = wallet.error ? undefined : wallet.data;
  const requested = params.get("network");
  const [choice, setChoice] = useState<string | null>(null);
  const [kind, setKind] = useState<"USDT" | "FEE">(params.get("asset") === "fee" ? "FEE" : "USDT");
  const selected = choice ?? (NETWORKS.some((n) => n.key === requested) ? requested! : "tron-nile");
  const network = w?.networks.find((n) => n.network === selected);
  const meta = NETWORKS.find((n) => n.key === selected)!;
  const ordered = DEPOSIT_ORDER.map((key) => NETWORKS.find((n) => n.key === key)!);
  const coin = network?.native.symbol ?? "the network coin";
  const what = kind === "USDT" ? meta.usdt : coin;
  const noFee = network && atomic(network.native.balanceAtomic) && BigInt(network.native.balanceAtomic) === 0n;
  return (
    <InvestorShell page="deposit" title="Add money" subtitle="Add USDT to your reID wallet to buy shares">
      <DataState loading={wallet.isLoading} error={wallet.error} onRetry={() => void wallet.mutate()} />
      <div className="iv-main-sidebar iv-deposit-page">
        <Panel className="iv-deposit-form">
          <fieldset className="iv-deposit-options">
            <legend>1. What are you adding?</legend>
            <div className="iv-deposit-methods iv-add-two">
              <label className={kind === "USDT" ? "iv-selected-option" : ""}>
                <input type="radio" name="deposit-kind" checked={kind === "USDT"} onChange={() => setKind("USDT")} />
                <span><strong>USDT</strong><small>Digital dollars. You buy shares with these.</small></span>
              </label>
              <label className={kind === "FEE" ? "iv-selected-option" : ""}>
                <input type="radio" name="deposit-kind" checked={kind === "FEE"} onChange={() => setKind("FEE")} />
                <span><strong>Fee coin ({coin})</strong><small>A small amount pays the network fee for each purchase.</small></span>
              </label>
            </div>
          </fieldset>
          <fieldset className="iv-deposit-options">
            <legend>2. Which network does your exchange or app send on?</legend>
            <div className="iv-deposit-methods iv-add-networks">
              {ordered.map((n) => (
                <label key={n.key} className={selected === n.key ? "iv-selected-option" : ""}>
                  <input type="radio" name="deposit-network" checked={selected === n.key} onChange={() => setChoice(n.key)} />
                  <span><strong>{n.short}</strong><small>{kind === "USDT" ? n.usdt : n.name} · {DEPOSIT_HINTS[n.key]}</small></span>
                </label>
              ))}
              <label className="iv-method-coming">
                <span className="iv-method-coming-content" aria-hidden="true"><input type="radio" disabled tabIndex={-1} /><span><strong>INFRA</strong><small>reAED and USDT</small></span></span>
                <span className="iv-coming-soon">Coming soon</span>
                <span className="sr-only">INFRA — Coming soon, unavailable</span>
              </label>
            </div>
          </fieldset>
          <div>
            <p className="iv-add-step">3. Send {what} to your address</p>
            {network ? (
              <div className="iv-deposit-address">
                <div className="iv-qr"><AddressQr value={network.address} label={`QR code for your ${meta.short} address`} /></div>
                <div>
                  <p>Send <strong>{what}</strong> on <strong>{meta.short}</strong> to</p>
                  <code data-deposit-wallet>{network.address}</code>
                  <div className="iv-action-row"><CopyButton value={network.address} /><Tag tone="amber">{meta.short} network only</Tag></div>
                  <small className="iv-add-warning">Choose {meta.short} in your exchange or app. Money sent on another network can be lost.</small>
                </div>
              </div>
            ) : (
              <p className="iv-muted">{wallet.isLoading ? "Loading your address…" : "Your address for this network isn’t available right now."}</p>
            )}
          </div>
          {network ? (
            <div className="iv-add-arrival" role="status">
              <strong>We’ll show it here when it arrives.</strong>
              <span>You have {amount(network.usdt.balanceAtomic, network.usdt.decimals, "USDT")} and {amount(network.native.balanceAtomic, network.native.decimals, network.native.symbol)} on {meta.short}. This updates every 30 seconds.</span>
              {kind === "USDT" && noFee ? <span>You’ll also need a little {coin} for the network fee. <button type="button" className="iv-text-link" onClick={() => setKind("FEE")}>Add {coin}</button></span> : null}
            </div>
          ) : null}
        </Panel>
        <Panel title="Your money" className="iv-recent-deposits">
          {w ? (
            w.networks.map((n) => (
              <div className="iv-recent-row" key={n.chainId}>
                <div><strong>{NETWORKS.find((x) => x.key === n.network)?.short ?? n.name}</strong><small className="iv-muted">{n.status === "ok" ? "Up to date" : "Unavailable right now"}</small></div>
                <span><strong>{amount(n.usdt.balanceAtomic, n.usdt.decimals, "USDT")}</strong><small className="iv-muted">{amount(n.native.balanceAtomic, n.native.decimals, n.native.symbol)}</small></span>
              </div>
            ))
          ) : null}
          <div className="iv-action-row"><Link className="iv-button iv-small" href="/invest/wallet">Open wallet</Link></div>
        </Panel>
      </div>
    </InvestorShell>
  );
}

export function MultichainWithdraw() {
  const { approvalOrigin } = usePlatform();
  const wallet = useWallet();
  const w = wallet.error ? undefined : wallet.data;
  return (
    <InvestorShell page="withdraw" title="Withdraw" subtitle="Send funds from your reID wallet">
      <Panel title="Send from the reID app">
        <p>Your funds stay in your own reID wallet. To send USDT or a network coin to another address, open the reID app, choose the network and approve the transfer there.</p>
        <a className="iv-button iv-primary" href={approvalOrigin} target="_blank" rel="noopener noreferrer">
          Open reID <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" />
        </a>
      </Panel>
      <DataState loading={wallet.isLoading} error={wallet.error} onRetry={() => void wallet.mutate()} />
      {w ? (
        <Panel title="Your addresses" subtitle="Balances you can send from reID">
          <div className="iv-mcw-grid">
            {w.networks.map((network) => (
              <NetworkCard key={network.chainId} network={network} />
            ))}
          </div>
        </Panel>
      ) : null}
      <ComingSoonRow what="Withdrawals on INFRA will be available when INFRA launches." />
    </InvestorShell>
  );
}

const INCOME_START = Date.UTC(2027, 1, 20);
type UsdPrices = Record<string, number>;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function useUsdPrices(): UsdPrices {
  const r = useSWR<UsdPrices>("/api/public/prices", (u: string) => fetch(u).then((x) => (x.ok ? x.json() : {})), { revalidateOnFocus: false, refreshInterval: 60000 });
  return r.data ?? {};
}
/** USD value of an on-chain amount (USDT counts as dollars; coins at the live price). */
function usdValue(atomicValue: string | null | undefined, decimals: number | null | undefined, symbol: string | null | undefined, prices: UsdPrices): number | null {
  if (!atomic(atomicValue) || decimals === null || decimals === undefined || !symbol) return null;
  const n = Number(units(atomicValue, decimals, 8).replace(/,/g, ""));
  const p = symbol === "USDT" ? 1 : prices[symbol.toUpperCase().replace(/^TBNB$/, "BNB")];
  return p ? n * p : null;
}
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Certificate({ h, buys, claims, onClaim, holder, prices }: { h: Holding; buys: Activity[]; claims: Activity[]; onClaim: (command: Command, network: string) => void; holder: string; prices: UsdPrices }) {
  const project = useResource<{ id: string; media?: { cid: string; mimeType: string }[] }>(`projects/${h.projectId}`, 0);
  const supply = useResource<{ maxFractions: string; phases: { status: string; priceUsdtMicros: string }[] }>(`projects/${h.projectId}/supply`, 60000);
  const perBlock = unitsPerBlockOf(h);
  const owned = Number(formatShares(h.totalShares, perBlock).replace(/,/g, "")) || 0;
  const s = supply.error ? undefined : supply.data;
  const price = s?.phases.find((p) => p.status === "ACTIVE")?.priceUsdtMicros;
  const total = s ? Number(s.maxFractions) : null;
  const media = (project.error ? undefined : project.data)?.media?.find((m) => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid));
  const brand = productForProject(h.projectId) ?? products.find((p) => p.name.toLowerCase() === h.title.toLowerCase());
  const image = media ? projectArtworkUrl(h.projectId, media.cid, "card") : brand?.image ?? null;
  const serial = `ES-${h.projectId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const invested = buys.reduce((t, b) => t + (usdValue(b.amountAtomic, b.decimals, b.symbol, prices) ?? 0), 0);
  const first = buys.length ? buys[buys.length - 1].at : null;
    const [open, setOpen] = useState(false);
  const claimable = h.chains.reduce((t, c) => t + (usdtSix(c.claimableAtomic, c.usdtDecimals) ?? 0n), 0n);
  const shown = Math.min(owned, 24);
  const ledger = buys.length ? <ol>{buys.map((b) => {
    const n = b.quantity ? formatShares(b.quantity, unitsPerBlockOf(b)) : "—";
    return <li key={b.id}>
      <time dateTime={b.at}>{shortDate(b.at)}</time>
      <span className="es-dots" />
      <span>{n} {n === "1" ? "block" : "blocks"}</span>
      <b>{b.symbol ? <TokenLogo symbol={b.symbol} /> : null}{(() => { const v = usdValue(b.amountAtomic, b.decimals, b.symbol, prices); return v !== null ? usd(v) : "—"; })()}{b.symbol && b.symbol !== "USDT" && atomic(b.amountAtomic) && b.decimals !== null ? <small className="es-coin"> {amount(b.amountAtomic, b.decimals, b.symbol)}</small> : null}</b>
      {b.explorerUrl ? <a href={b.explorerUrl} target="_blank" rel="noopener noreferrer" aria-label="View transaction"><ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a> : <span />}
    </li>;
  })}</ol> : <p className="es-empty">Purchases will be listed here.</p>;
  return (
    <article className="es-tile">
      <header>
        <span className="es-cert-thumb">{image ? <Image src={image} alt="" fill sizes="56px" unoptimized={image.startsWith("/api/")} /> : <b>{h.title.slice(0, 2).toUpperCase()}</b>}</span>
        <div><small>{serial}</small><h3>{h.title}</h3></div>
        <span className="es-tile-nets">{h.chains.map((c) => <TokenLogo key={c.chainId} symbol={NET_COIN[c.network] ?? "?"} />)}</span>
      </header>
      <div className="es-tile-hold">
        <strong>{owned.toLocaleString("en-US")}</strong><span>{owned === 1 ? "block" : "blocks"}</span>
        <div className="es-cert-tiles" aria-hidden="true">{Array.from({ length: shown }, (_, i) => <i key={i} style={{ animationDelay: `${i * 20}ms` }} />)}{owned > shown ? <em>+{(owned - shown).toLocaleString("en-US")}</em> : null}</div>
      </div>
      <dl className="es-tile-facts">
        <div><dt>Share</dt><dd>{total ? `${((owned / total) * 100).toLocaleString("en-US", { maximumFractionDigits: 3 })}%` : "—"}</dd></div>
        <div><dt>Value today</dt><dd>{price ? usd(owned * Number(price) / 1e6) : "—"}</dd></div>
        <div><dt>Ready to claim</dt><dd className={claimable > 0n ? "es-up" : ""}>{usd(Number(units(claimable.toString(), 6, 6).replace(/,/g, "")))}</dd></div>
      </dl>
      <div className="es-tile-actions">
        <button type="button" className="es-tile-more" onClick={() => setOpen(true)}>Details</button>
        {(() => { const c = h.chains.find((x) => atomic(x.claimableAtomic) && BigInt(x.claimableAtomic) > 0n); return <button type="button" className="iv-button iv-small iv-primary" disabled={!c} onClick={() => c && onClaim({ type: "CLAIM", projectId: h.projectId, chainId: c.chainId }, networkName(c.network))}>Claim</button>; })()}
      </div>
      {open ? <Modal title={`${h.title} · ${serial}`} onClose={() => setOpen(false)}>
        <div className="es-detail">
          <p className="es-detail-sub">Held by {holder}{first ? ` · since ${shortDate(first)}` : ""} · <Link href={`/invest/products/${h.projectId}`}>Open project <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></Link></p>
          <dl className="es-tile-facts">
            <div><dt>Blocks</dt><dd>{owned.toLocaleString("en-US")}</dd></div>
            <div><dt>Invested</dt><dd>{buys.length ? usd(invested) : "—"}</dd></div>
          </dl>
          <div className="es-cert-ledger"><p>Purchase history</p>{ledger}</div>
          <div className="es-cert-div">
            <div className="es-cert-div-head"><p>Dividends</p><span>{claims.length ? `${claims.length} ${claims.length === 1 ? "payout" : "payouts"} claimed` : "First dividends after 20 Feb 2027"}</span></div>
            {h.chains.map((c) => {
              const can = atomic(c.claimableAtomic) ? BigInt(c.claimableAtomic) : 0n;
              return (
                <div key={c.chainId} className="es-cert-pay">
                  <TokenLogo symbol={NET_COIN[c.network] ?? "?"} />
                  <div><b>{networkName(c.network)}</b><small>{formatShares(c.shares, perBlock)} shares on this network</small></div>
                  <div><small>Ready to claim</small><b>{usd(usdValue(c.claimableAtomic, c.usdtDecimals, "USDT", prices) ?? 0)}</b></div>
                  <div><small>Claimed</small><b>{usd(usdValue(c.claimedAtomic, c.usdtDecimals, "USDT", prices) ?? 0)}</b></div>
                  <button type="button" className="iv-button iv-small iv-primary" disabled={can === 0n} onClick={() => { setOpen(false); onClaim({ type: "CLAIM", projectId: h.projectId, chainId: c.chainId }, networkName(c.network)); }}>Claim</button>
                </div>
              );
            })}
            {claims.length ? <ul className="es-claims">{claims.map((c) => <li key={c.id}><time dateTime={c.at}>{shortDate(c.at)}</time><span>{networkName(c.network)}</span><b>+{usd(usdValue(c.amountAtomic, c.decimals, c.symbol ?? "USDT", prices) ?? 0)}</b></li>)}</ul> : null}
          </div>
        </div>
      </Modal> : null}
    </article>
  );
}

export function MultichainEarnings() {
  const { user } = usePlatform();
  const portfolio = useResource<MultichainPortfolioResponse>("multichain/portfolio", 30000);
  const buysRes = useResource<MultichainActivityResponse>("multichain/activity?type=BUY", 60000);
  const claimsRes = useResource<MultichainActivityResponse>("multichain/activity?type=CLAIM", 60000);
  const [claim, setClaim] = useState<{ command: Command; network: string } | null>(null);
  const [now] = useState(() => Date.now());
  const items = portfolio.error ? [] : (portfolio.data?.items ?? []);
  const buys = buysRes.error ? [] : (buysRes.data?.items ?? []).filter((a) => a.type === "BUY" && a.status !== "failed");
  const claims = claimsRes.error ? [] : (claimsRes.data?.items ?? []).filter((a) => a.type === "CLAIM" && a.status === "confirmed");
  const totals = (() => {
    let claimable = 0n,
      claimed = 0n,
      complete = true;
    for (const h of items)
      for (const c of h.chains) {
        const a = usdtSix(c.claimableAtomic, c.usdtDecimals),
          b = usdtSix(c.claimedAtomic, c.usdtDecimals);
        if (a === null || b === null) complete = false;
        claimable += a ?? 0n;
        claimed += b ?? 0n;
      }
    return { claimable, claimed, complete };
  })();
  const blocksOf = (h: Holding) => Number(formatShares(h.totalShares, unitsPerBlockOf(h)).replace(/,/g, "")) || 0;
  const blocks = items.reduce((t, h) => t + blocksOf(h), 0);
  const prices = useUsdPrices();
  const invested = buys.reduce((t, b) => t + (usdValue(b.amountAtomic, b.decimals, b.symbol, prices) ?? 0), 0);
  const firstBuy = buys.length ? Date.parse(buys[buys.length - 1].at) : now;
  const span = Math.max(1, INCOME_START - firstBuy);
  const progress = Math.min(100, Math.max(2, ((now - firstBuy) / span) * 100));
  const days = Math.max(0, Math.ceil((INCOME_START - now) / 86400000));
  const tones = ["#0091ff", "#7c5cff", "#12b76a", "#f79009", "#ee46bc"];
  return (
    <InvestorShell page="earnings" title="My dividends" subtitle="Revenue from the projects you own, shown in US dollars">
      <DataState loading={portfolio.isLoading} error={portfolio.error} onRetry={() => void portfolio.mutate()} />
      {portfolio.data && !portfolio.error ? (
        <section className="es-statement">
          <div className="es-st-top">
            <div className="es-st-id"><small>Portfolio statement</small><span>{user.name} · as of {shortDate(new Date(now).toISOString())}</span></div>
            <div className="es-st-figs">
              <div><small>Blocks held</small><strong>{blocks.toLocaleString("en-US")}</strong><span>in {items.length} {items.length === 1 ? "project" : "projects"}</span></div>
              <div><small>Invested</small><strong>{buys.length ? usd(invested) : "—"}</strong><span>{buys.length} {buys.length === 1 ? "purchase" : "purchases"}</span></div>
              <div><small>Ready to claim</small><strong>{usd(Number(units(totals.claimable.toString(), 6, 6).replace(/,/g, "")))}</strong><span>Claimed {usd(Number(units(totals.claimed.toString(), 6, 6).replace(/,/g, "")))}</span></div>
            </div>
          </div>
          {items.length ? <div className="es-ribbon" aria-label="Ownership by project">
            {items.map((h, i) => <span key={h.projectId} style={{ flexGrow: blocksOf(h) || 1, background: tones[i % tones.length] }} title={`${h.title}: ${blocksOf(h)} blocks`}><b>{h.title}</b><em>{blocksOf(h)}</em></span>)}
          </div> : null}
          <div className="es-timeline">
            <div className="es-tl-track"><i style={{ width: `${progress}%` }} /><span className="es-tl-now" style={{ left: `${progress}%` }}>Today</span></div>
            <div className="es-tl-labels">
              <div><small>First purchase</small><b>{buys.length ? shortDate(buys[buys.length - 1].at) : "—"}</b></div>
              <div className="es-tl-mid"><small>Income starts</small><b>20 Feb 2027</b><span>{days > 0 ? `${days} days to go` : "Live"}</span></div>
              <div className="es-tl-end"><small>Paid</small><b>Lifelong ∞</b></div>
            </div>
          </div>
          {!totals.complete ? <p className="iv-muted">Some amounts could not be read right now, so these totals may be incomplete.</p> : null}
        </section>
      ) : null}
      {portfolio.data && !portfolio.error && items.length === 0 ? (
        <p className="iv-empty">
          You don’t own any shares yet, so there is nothing to claim. <Link href="/invest/home">Choose your blocks</Link>
        </p>
      ) : null}
      <div className="es-tiles">{items.map((h: Holding) => <Certificate key={h.projectId} h={h} prices={prices} holder={user.name} buys={buys.filter((b) => b.projectId === h.projectId)} claims={claims.filter((c) => c.projectId === h.projectId)} onClaim={(command, network) => setClaim({ command, network })} />)}</div>
      <ComingSoonRow what="Earnings from INFRA projects will appear here when INFRA launches." />
      {claim ? (
        <MultichainReview
          command={claim.command}
          network={claim.network}
          onClose={() => {
            setClaim(null);
            void portfolio.mutate();
            void claimsRes.mutate();
          }}
        />
      ) : null}
    </InvestorShell>
  );
}

function ActivityRow({ item }: { item: Activity }) {
  const value = item.amountAtomic && item.decimals !== null && item.symbol ? amount(item.amountAtomic, item.decimals, item.symbol) : null;
  const shares = item.quantity ? formatShares(item.quantity, unitsPerBlockOf(item)) : null;
  const sign = item.type === "CLAIM" ? "+" : item.type === "BUY" ? "−" : "";
  return (
    <li className="iv-mcw-activity-row">
      <span className={`iv-act-icon iv-act-${item.type.toLowerCase()}`}>{item.symbol ? <TokenLogo symbol={item.symbol} /> : <span aria-hidden="true">⇄</span>}</span>
      <div className="iv-act-main">
        <strong>{TYPES[item.type] ?? item.type}{shares ? <em> · {shares} {shares === "1" ? "share" : "shares"}</em> : null}</strong>
        <span className="iv-muted">{item.projectTitle ?? "Project"} · {networkName(item.network)}</span>
      </div>
      <div className="iv-act-side">
        {value ? <span className={`iv-mcw-amount ${sign === "+" ? "is-in" : sign ? "is-out" : ""}`}>{sign}{value}</span> : null}
        <span className="iv-act-meta">
          {item.status !== "confirmed" ? <Tag tone={STATUS_TONE[item.status] ?? "neutral"}>{item.status === "pending" ? "Pending" : "Failed"}</Tag> : <i className="iv-act-ok" title="Confirmed">✓</i>}
          <time dateTime={item.at}>{new Date(item.at).toLocaleDateString([], { day: "numeric", month: "short" })}, {new Date(item.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
          {item.explorerUrl ? <a href={item.explorerUrl} target="_blank" rel="noopener noreferrer" aria-label="View on explorer"><ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a> : null}
        </span>
      </div>
    </li>
  );
}

export function MultichainActivityFeed({ limit, network = "", type = "" }: { limit?: number; network?: string; type?: string }) {
  const { live } = usePlatform();
  const query = (cursor: string | null) => {
    const q = new URLSearchParams();
    if (network) q.set("network", network);
    if (type) q.set("type", type);
    if (cursor) q.set("cursor", cursor);
    const s = q.toString();
    return `multichain/activity${s ? `?${s}` : ""}`;
  };
  const pages = useSWRInfinite<MultichainActivityResponse>(
    (index, previous: MultichainActivityResponse | null) => (!live ? null : index === 0 ? query(null) : previous?.nextCursor ? query(previous.nextCursor) : null),
    (path: string) => api<MultichainActivityResponse>(path),
    { revalidateFirstPage: true, refreshInterval: 30000, shouldRetryOnError: false },
  );
  const items = (pages.data ?? []).flatMap((p) => p.items);
  const shown = limit ? items.slice(0, limit) : items;
  const more = !limit && pages.data?.at(-1)?.nextCursor;
  return (
    <>
      <DataState loading={pages.isLoading} error={pages.error} empty={!pages.isLoading && !pages.error && items.length === 0} onRetry={() => void pages.mutate()}>
        No activity yet.
      </DataState>
      {shown.length ? (
        <ul className="iv-mcw-activity">
          {shown.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
      {more ? (
        <button type="button" className="iv-button" disabled={pages.isValidating} onClick={() => void pages.setSize(pages.size + 1)}>
          Load more
        </button>
      ) : null}
    </>
  );
}

export function ActivityPanel() {
  const [network, setNetwork] = useState("");
  const [type, setType] = useState("");
  return (
    <>
      <Panel title="Activity" subtitle="Purchases, claims and share transfers on BNB Smart Chain, Ethereum and TRON" className="iv-wallet-activity">
        <div className="iv-mcw-filters">
          <label>
            Network
            <select value={network} onChange={(e) => setNetwork(e.target.value)}>
              <option value="">All networks</option>
              {NETWORKS.map((n) => (
                <option key={n.key} value={n.key}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All activity</option>
              {Object.entries(TYPES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <MultichainActivityFeed key={`${network}-${type}`} network={network} type={type} />
      </Panel>
      <ComingSoonRow what="INFRA activity will appear here when INFRA launches." />
    </>
  );
}

export function MultichainActivity() {
  return (
    <InvestorShell page="activity" title="Activity" subtitle="Purchases, claims and share transfers">
      <ActivityPanel />
    </InvestorShell>
  );
}

export function MultichainHome() {
  const { user } = usePlatform();
  return (
    <InvestorShell page="home" title={`Welcome back, ${user.name.split(/\s+/)[0]}`} subtitle="Exclusive Seed">
      <DashboardLanding />
    </InvestorShell>
  );
}

export function MarketplaceComingSoon() {
  return (
    <InvestorShell page="marketplace" title="Resale marketplace" subtitle="Buy and sell shares with other investors">
      <Panel className="iv-mcw-summary">
        <Tag tone="neutral">Coming soon</Tag>
        <p>Reselling shares on BNB Smart Chain, Ethereum and TRON is coming soon. Until then, your shares stay in your reID wallet and keep earning revenue.</p>
        <Link className="iv-button iv-primary" href="/invest/explore">
          Explore projects
        </Link>
      </Panel>
    </InvestorShell>
  );
}
