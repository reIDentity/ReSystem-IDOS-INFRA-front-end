"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import useSWR from "swr";
import type { MultichainWalletResponse } from "@/lib/platform/api.generated";
import { units } from "@/lib/platform/money";
import { CopyButton, Modal, Tag } from "./InvestorUI";

type Wallet = MultichainWalletResponse;
type Network = Wallet["networks"][number];
type Prices = { BNB: number; ETH: number; TRX: number; USDT: number; source: string; updatedAt: string };
type Token = { network: string; contract: string; symbol: string; name: string; decimals: number; balanceAtomic?: string };
type Currency = "USD" | "USDT";

const LOOK: Record<string, { label: string; tone: string; mark: string }> = {
  "bsc-testnet": { label: "BNB Chain Testnet", tone: "bnb", mark: "BNB" },
  sepolia: { label: "Ethereum Sepolia", tone: "eth", mark: "ETH" },
  "tron-nile": { label: "TRON Nile", tone: "trx", mark: "TRX" },
};
const ICON_SET = "https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/";
const KNOWN_ICONS = new Set(["bnb", "eth", "trx", "usdt", "usdc", "dai", "busd", "tusd", "link", "uni", "btc", "wbtc", "matic", "shib", "aave"]);
function TokenLogo({ symbol }: { symbol: string }) {
  const s = symbol.toLowerCase().replace(/^w(?=bnb$|eth$|trx$)/, "").replace(/^tbnb$/, "bnb");
  const [failed, setFailed] = useState(false);
  if (failed || !KNOWN_ICONS.has(s)) return <span className="iv-wb-mark" aria-hidden="true">{symbol.slice(0, 4)}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="iv-wb-logo" src={`${ICON_SET}${s}.svg`} alt="" width={32} height={32} loading="lazy" onError={() => setFailed(true)} />;
}
export { TokenLogo };
// Default tokens shown in every block (verified on each testnet); more can be imported.
const DEFAULT_TOKENS: Record<string, Token[]> = {
  "bsc-testnet": [{ network: "bsc-testnet", contract: "0x64544969ed7ebf5f083679233325356ebe738930", symbol: "USDC", name: "USD Coin", decimals: 18 }],
  sepolia: [{ network: "sepolia", contract: "0x1c7d4b196cb0c7b01d743fbc6116a902379c7238", symbol: "USDC", name: "USD Coin", decimals: 6 }],
  "tron-nile": [{ network: "tron-nile", contract: "TEMVynQpntMqkPxP6wXTW2K7e4sM3cRmWz", symbol: "USDC", name: "USD Coin", decimals: 6 }],
};
const STABLE = /^(USDT|USDC|BUSD|DAI|FDUSD|TUSD|USDD)$/i;
const jsonFetch = async <T,>(url: string): Promise<T> => { const r = await fetch(url); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Request failed"); return j as T; };
const toNumber = (atomic: string | null | undefined, decimals: number) => (atomic && /^[0-9]+$/.test(atomic) ? Number(units(atomic, decimals, Math.min(decimals, 8)).replace(/,/g, "")) : null);
const tokenAmount = (atomic: string | null | undefined, decimals: number) => (atomic && /^[0-9]+$/.test(atomic) ? units(atomic, decimals, Math.min(decimals, 6)) : "—");

export function priceOf(symbol: string, prices?: Prices): number | null {
  if (!prices) return null;
  const s = symbol.toUpperCase().replace(/^W(?=BNB$|ETH$|TRX$)/, "").replace(/^TBNB$/, "BNB").replace(/^SEPOLIAETH$/, "ETH");
  if (STABLE.test(s)) return s === "USDT" ? prices.USDT : 1;
  return s === "BNB" ? prices.BNB : s === "ETH" ? prices.ETH : s === "TRX" ? prices.TRX : null;
}
function money(usd: number | null, currency: Currency, prices?: Prices) {
  if (usd === null) return "—";
  const value = currency === "USD" ? usd : usd / (prices?.USDT || 1);
  const text = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "USD" ? `$${text}` : `${text} USDT`;
}
const storeKey = (network: string, address: string) => `es_tokens:${network}:${address.toLowerCase()}`;
function loadTokens(network: string, address: string): Token[] { try { return JSON.parse(window.localStorage.getItem(storeKey(network, address)) || "[]"); } catch { return []; } }
function saveTokens(network: string, address: string, tokens: Token[]) { try { window.localStorage.setItem(storeKey(network, address), JSON.stringify(tokens.map(t => ({ network: t.network, contract: t.contract, symbol: t.symbol, name: t.name, decimals: t.decimals })))); } catch { /* storage may be unavailable */ } }

function useImported(network: Network) {
  const stored = useSWR(["local-tokens", network.network, network.address], () => loadTokens(network.network, network.address), { revalidateOnFocus: false });
  const defaults = DEFAULT_TOKENS[network.network] ?? [];
  const imported = (stored.data ?? []).filter(t => !defaults.some(d => d.contract.toLowerCase() === t.contract.toLowerCase()));
  const tokens = [...defaults, ...imported];
  const key = tokens.length ? ["tokens", network.network, network.address, tokens.map(t => t.contract).join(",")] : null;
  const balances = useSWR(key, () => Promise.all(tokens.map(t => jsonFetch<Token>(`/api/public/token?network=${network.network}&contract=${encodeURIComponent(t.contract)}&owner=${encodeURIComponent(network.address)}`).then(x => x.balanceAtomic).catch(() => undefined))), { refreshInterval: 60000 });
  const withBalances = tokens.map((t, i) => ({ ...t, balanceAtomic: balances.data?.[i], fixed: defaults.includes(t) }));
  const update = (next: Token[]) => { const own = next.filter(t => !defaults.includes(t)); saveTokens(network.network, network.address, own); void stored.mutate(own, { revalidate: false }); };
  return { tokens: withBalances, add: (t: Token) => update([...imported.filter(x => x.contract.toLowerCase() !== t.contract.toLowerCase()), t]), remove: (c: string) => update(imported.filter(x => x.contract !== c)) };
}

type Row = { key: string; symbol: string; name: string; amount: string; usd: number | null; contract?: string };
function rowsFor(network: Network, imported: (Token & { fixed?: boolean })[], prices?: Prices): Row[] {
  const nativeQty = toNumber(network.native.balanceAtomic, network.native.decimals);
  const usdtQty = toNumber(network.usdt.balanceAtomic, network.usdt.decimals);
  const np = priceOf(network.native.symbol, prices) ?? priceOf(LOOK[network.network]?.mark || "", prices);
  return [
    { key: "native", symbol: network.native.symbol, name: ({ BNB: "BNB", TBNB: "BNB", ETH: "Ether", TRX: "TRON" } as Record<string, string>)[network.native.symbol.toUpperCase()] ?? "Network coin", amount: tokenAmount(network.native.balanceAtomic, network.native.decimals), usd: nativeQty !== null && np !== null ? nativeQty * np : null },
    { key: "usdt", symbol: "USDT", name: "Tether USD", amount: tokenAmount(network.usdt.balanceAtomic, network.usdt.decimals), usd: usdtQty !== null && prices ? usdtQty * prices.USDT : null },
    ...imported.map(t => { const q = toNumber(t.balanceAtomic, t.decimals), p = priceOf(t.symbol, prices); return { key: t.contract, contract: t.fixed ? undefined : t.contract, symbol: t.symbol, name: t.name, amount: tokenAmount(t.balanceAtomic, t.decimals), usd: q !== null && p !== null ? q * p : null }; }),
  ];
}
const sum = (rows: Row[]) => rows.reduce((s, r) => s + (r.usd ?? 0), 0);

function ImportToken({ network, onAdd, onClose }: { network: Network; onAdd: (t: Token) => void; onClose: () => void }) {
  const [contract, setContract] = useState(""); const [busy, setBusy] = useState(false); const [found, setFound] = useState<Token | null>(null); const [error, setError] = useState("");
  const tron = network.network === "tron-nile";
  async function lookUp(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setFound(null);
    try { setFound(await jsonFetch<Token>(`/api/public/token?network=${network.network}&contract=${encodeURIComponent(contract.trim())}&owner=${encodeURIComponent(network.address)}`)); }
    catch (e) { setError(e instanceof Error ? e.message : "Token could not be read."); }
    finally { setBusy(false); }
  }
  return <Modal title={`Import token · ${LOOK[network.network]?.label ?? network.name}`} onClose={onClose}>
    <form className="iv-wb-import" onSubmit={lookUp}>
      <label className="iv-form-label">Token contract address
        <input className="iv-input mono" value={contract} onChange={e => { setContract(e.target.value); setFound(null); }} placeholder={tron ? "T…" : "0x…"} autoFocus required spellCheck={false} />
      </label>
      {!found ? <button className="iv-button iv-primary iv-full" disabled={busy || !contract.trim()}>{busy ? "Reading the network…" : "Find token"}</button> : null}
      {error ? <p className="iv-form-error" role="alert">{error}</p> : null}
    </form>
    {found ? <div className="iv-wb-found">
      <div className="iv-wb-row"><TokenLogo symbol={found.symbol} /><div><strong>{found.symbol}</strong><small>{found.name} · {found.decimals} decimals</small></div><b>{tokenAmount(found.balanceAtomic, found.decimals)}</b></div>
      <button className="iv-button iv-primary iv-full" onClick={() => { onAdd(found); onClose(); }}>Add {found.symbol} to wallet</button>
    </div> : null}
    <p className="iv-muted iv-wb-note">Only add tokens you trust. Imported tokens are saved on this device.</p>
  </Modal>;
}

function NetworkBlock({ network, prices, currency, onTotal }: { network: Network; prices?: Prices; currency: Currency; onTotal: (key: string, usd: number) => void }) {
  const look = LOOK[network.network] ?? { label: network.name, tone: "bnb", mark: network.native.symbol };
  const imported = useImported(network);
  const [importing, setImporting] = useState(false);
  const rows = rowsFor(network, imported.tokens, prices);
  const total = sum(rows);
  useEffect(() => { onTotal(network.network, total); }, [network.network, total, onTotal]);
  return <article className={`iv-wb-block iv-wb-${look.tone}`}>
    <header className="iv-wb-head">
      <span className="iv-wb-chain"><TokenLogo symbol={look.mark} /></span>
      <div><h3>{look.label}</h3><small>{network.status === "ok" ? "Live" : "Could not read right now"}</small></div>
      {network.status === "ok" ? <Tag tone="green">Live</Tag> : <Tag tone="amber">Unavailable</Tag>}
    </header>
    <div className="iv-wb-total"><small>Balance</small><strong>{prices ? money(total, currency, prices) : "—"}</strong></div>
    <ul className="iv-wb-tokens">
      {rows.map(r => <li key={r.key} className="iv-wb-row">
        <TokenLogo symbol={r.symbol} />
        <div><strong>{r.symbol}</strong><small>{r.name}</small></div>
        <div className="iv-wb-amt"><b>{r.amount}</b><small>{r.usd === null ? (prices ? "No price" : "—") : money(r.usd, currency, prices)}</small></div>
        {r.contract ? <button className="iv-wb-remove" aria-label={`Remove ${r.symbol}`} onClick={() => imported.remove(r.contract!)}>×</button> : null}
      </li>)}
    </ul>
    <button className="iv-wb-import-btn" onClick={() => setImporting(true)}>+ Import token</button>
    <p className="iv-mcw-address mono">{network.address}</p>
    <div className="iv-action-row">
      <CopyButton value={network.address} />
      <a className="iv-button iv-small" href={network.explorerUrl} target="_blank" rel="noopener noreferrer">Explorer <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>
      <Link className="iv-button iv-small iv-primary" href={`/invest/deposit?network=${network.network}`}>Deposit</Link>
    </div>
    {importing ? <ImportToken network={network} onAdd={imported.add} onClose={() => setImporting(false)} /> : null}
  </article>;
}

export function WalletBlocks({ wallet }: { wallet: Wallet }) {
  const prices = useSWR<Prices>("/api/public/prices", jsonFetch, { refreshInterval: 60000, shouldRetryOnError: false });
  const [currency, setCurrency] = useState<Currency>("USD");
  const [totals, setTotals] = useState<Record<string, number>>({});
  const onTotal = useState(() => (key: string, usd: number) => setTotals(t => (t[key] === usd ? t : { ...t, [key]: usd })))[0];
  const p = prices.data;
  const overall = wallet.networks.reduce((s, n) => s + (totals[n.network] ?? 0), 0);
  return <>
    <section className="iv-wb-summary">
      <div className="iv-wb-summary-main">
        <div className="iv-wb-summary-label"><span>Total balance</span><div className="iv-wb-switch" role="group" aria-label="Show balance in">{(["USD", "USDT"] as const).map(c => <button key={c} aria-pressed={currency === c} onClick={() => setCurrency(c)}>{c}</button>)}</div></div>
        <strong>{p ? money(overall, currency, p) : prices.error ? "Prices unavailable" : "…"}</strong>
        <small>{p ? `${currency === "USD" ? `≈ ${money(overall, "USDT", p)}` : `≈ ${money(overall, "USD", p)}`} · Updated ${new Date(p.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Fetching live prices"}{wallet.complete ? "" : " · Some networks could not be read"}</small>
        <div className="iv-action-row"><Link className="iv-button iv-primary" href="/invest/deposit">Deposit</Link><Link className="iv-button" href="/invest/withdraw">Withdraw</Link></div>
      </div>
      <div className="iv-wb-split">
        <div className="iv-wb-bar" aria-hidden="true">{wallet.networks.map(n => <i key={n.network} className={`iv-wb-${LOOK[n.network]?.tone}`} style={{ flexGrow: overall > 0 ? (totals[n.network] ?? 0) : 1 }} />)}</div>
        <ul>{wallet.networks.map(n => <li key={n.network} className={`iv-wb-${LOOK[n.network]?.tone}`}><span><i />{LOOK[n.network]?.label ?? n.name}</span><b>{p ? money(totals[n.network] ?? 0, currency, p) : "—"}</b><small>{overall > 0 ? `${Math.round(((totals[n.network] ?? 0) / overall) * 100)}%` : "0%"}</small></li>)}</ul>
      </div>
    </section>
    <div className="iv-wb-grid">{wallet.networks.map(n => <NetworkBlock key={n.chainId} network={n} prices={p} currency={currency} onTotal={onTotal} />)}</div>
  </>;
}
