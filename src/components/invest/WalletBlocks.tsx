"use client";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import useSWR from "swr";
import type { MultichainWalletResponse } from "@/lib/platform/api.generated";
import { units } from "@/lib/platform/money";
import { CopyButton, Modal, Tag } from "./InvestorUI";
import { usePlatform } from "./PlatformProvider";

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

function WalletQr({ value }: { value: string }) {
  const [qr, setQr] = useState<{ value: string; data: string } | null>(null);
  useEffect(() => {
    let current = true;
    void import("qrcode").then(({ toDataURL }) => toDataURL(value, { width: 220, margin: 1, errorCorrectionLevel: "M" })).then(data => { if (current) setQr({ value, data }); }).catch(() => { if (current) setQr(null); });
    return () => { current = false; };
  }, [value]);
  // eslint-disable-next-line @next/next/no-img-element
  return qr?.value === value ? <img className="iv-wb-qr" src={qr.data} alt="QR code of your address" width={160} height={160} /> : <span className="iv-wb-qr is-empty" aria-hidden="true" />;
}

type Mode = "deposit" | "withdraw";
const validAddress = (network: string, v: string) => network === "tron-nile" ? /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(v) : /^0x[0-9a-fA-F]{40}$/.test(v);
/** Deposit or withdraw one token: pick the token, then its address with QR (deposit) or the recipient and amount (withdraw). */
function TokenAction({ mode, initial, rows, network, label, approvalOrigin, onClose }: { mode: Mode; initial: string | null; rows: Row[]; network: Network; label: string; approvalOrigin: string; onClose: () => void }) {
  const [token, setToken] = useState<string | null>(initial ?? null);
  const [tab, setTab] = useState<Mode>(mode);
  const fixed = initial !== null;
  const [to, setTo] = useState(""); const [amount, setAmount] = useState("");
  const chosen = rows.find(r => r.key === token);
  const balance = chosen && chosen.amount !== "—" ? Number(chosen.amount.replace(/,/g, "")) : null;
  const addressOk = validAddress(network.network, to.trim());
  const value = Number(amount);
  const amountOk = amount !== "" && value > 0 && (balance === null || value <= balance);
  return <Modal title={chosen ? `${chosen.symbol} · ${label}` : `${tab === "deposit" ? "Deposit" : "Withdraw"} · ${label}`} onClose={onClose}>
    <div className="iv-wb-modal">
      {chosen && fixed ? <div className="iv-wb-token-head"><TokenLogo symbol={chosen.symbol} /><div><strong>{chosen.amount} {chosen.symbol}</strong><small>{chosen.name}</small></div></div> : null}
      <div className="iv-wb-tabs" role="tablist" aria-label="Deposit or withdraw">{(["deposit", "withdraw"] as const).map(m => <button key={m} type="button" role="tab" aria-selected={tab === m} onClick={() => setTab(m)}>{m === "deposit" ? "Deposit" : "Withdraw"}</button>)}</div>
      {fixed ? null : <>
        <p className="iv-wb-step">Choose the token</p>
        <div className="iv-wb-chips" role="radiogroup" aria-label="Token">{rows.map(r => <button type="button" role="radio" aria-checked={token === r.key} key={r.key} onClick={() => setToken(r.key)}><TokenLogo symbol={r.symbol} />{r.symbol}</button>)}</div>
      </>}
      {chosen && tab === "deposit" ? <>
        <p className="iv-wb-step">Send {chosen.symbol} on {label} to this address</p>
        <div className="iv-wb-qr-box"><WalletQr value={network.address} /></div>
        <code className="iv-wb-code mono">{network.address}</code>
        <div className="iv-action-row"><CopyButton value={network.address} /><Tag tone="amber">{label} only</Tag></div>
        <p className="iv-add-warning">Only send {chosen.symbol} on the {label} network.</p>
      </> : null}
      {chosen && tab === "withdraw" ? <>
        
        <label className="iv-form-label">Recipient address on {label}
          <input className="iv-input mono" value={to} onChange={e => setTo(e.target.value)} placeholder={network.network === "tron-nile" ? "T…" : "0x…"} spellCheck={false} />
        </label>
        {to && !addressOk ? <p className="iv-form-error">Enter a valid {label} address.</p> : null}
        <label className="iv-form-label">Amount ({chosen.symbol})
          <span className="iv-wb-amount"><input className="iv-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0.00" /><button type="button" onClick={() => balance !== null && setAmount(String(balance))}>Max</button></span>
        </label>
        <small className="iv-muted">Available: {chosen.amount} {chosen.symbol}</small>
        {amount && !amountOk ? <p className="iv-form-error">Enter an amount up to your available balance.</p> : null}
                <p className="iv-muted">Your funds stay in your own wallet, so the transfer is signed in reID. Send {amountOk ? `${amount} ` : ""}{chosen.symbol} on {label}{addressOk ? ` to ${to.trim().slice(0, 8)}…${to.trim().slice(-6)}` : ""} and approve it there.</p>
        <a className={`iv-button iv-primary iv-full${addressOk && amountOk ? "" : " is-disabled"}`} aria-disabled={!(addressOk && amountOk)} href={addressOk && amountOk ? approvalOrigin : undefined} target="_blank" rel="noopener noreferrer" onClick={e => { if (!(addressOk && amountOk)) e.preventDefault(); }}>Continue in reID <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a>
      </> : null}
    </div>
  </Modal>;
}
/** One network, opened from its button: tokens, address with QR, then deposit or withdraw step by step (token first). */
function NetworkBlock({ network, prices, open, onTotal }: { network: Network; prices?: Prices; open: boolean; onTotal: (key: string, usd: number) => void }) {
  const look = LOOK[network.network] ?? { label: network.name, tone: "bnb", mark: network.native.symbol };
  const imported = useImported(network);
  const { approvalOrigin } = usePlatform();
  const [importing, setImporting] = useState(false);
  const [action, setAction] = useState<{ mode: Mode; token: string | null } | null>(null);
  const rows = rowsFor(network, imported.tokens, prices);
  const total = sum(rows);
  useEffect(() => { onTotal(network.network, total); }, [network.network, total, onTotal]);
  if (!open) return null;
  return <article className={`iv-wb-block iv-wb-open iv-wb-${look.tone}`} aria-label={`${look.label} wallet`}>
    <header className="iv-wb-head">
      <span className="iv-wb-chain"><TokenLogo symbol={look.mark} /></span>
      <div><h3>{look.label}</h3><small>{network.status === "ok" ? "Live" : "Could not read right now"}</small></div>
      <div className="iv-wb-total"><small>Balance</small><strong>{prices ? money(total, "USD", prices) : "—"}</strong></div>
    </header>
    <div className="iv-wb-actions">
      <button type="button" className="iv-button iv-primary" onClick={() => setAction({ mode: "deposit", token: null })}>Deposit</button>
      <button type="button" className="iv-button" onClick={() => setAction({ mode: "withdraw", token: null })}>Withdraw</button>
    </div>
    <ul className="iv-wb-tokens">
      {rows.map(r => <li key={r.key} className="iv-wb-row iv-wb-row-click" onClick={e => { if (!(e.target as HTMLElement).closest("button")) setAction({ mode: "deposit", token: r.key }); }}>
        <TokenLogo symbol={r.symbol} />
        <div><strong>{r.symbol}</strong><small>{r.name}</small></div>
        <div className="iv-wb-amt"><b>{r.amount}</b><small>{r.usd === null ? (prices ? "No price" : "—") : money(r.usd, "USD", prices)}</small></div>
        <button type="button" className="iv-wb-row-open" aria-label={`${r.symbol}: deposit or withdraw`} onClick={() => setAction({ mode: "deposit", token: r.key })}>›</button>
        {r.contract ? <button className="iv-wb-remove" aria-label={`Remove ${r.symbol}`} onClick={() => imported.remove(r.contract!)}>×</button> : null}
      </li>)}
    </ul>
    <button className="iv-wb-import-btn" onClick={() => setImporting(true)}>+ Import token</button>
    <div className="iv-wb-foot"><p className="iv-mcw-address mono">{network.address}</p><div className="iv-action-row"><CopyButton value={network.address} /><a className="iv-button iv-small" href={network.explorerUrl} target="_blank" rel="noopener noreferrer">Explorer <ArrowUpRight className="ext-arrow" size={14} strokeWidth={2.4} aria-hidden="true" /></a></div></div>
    {importing ? <ImportToken network={network} onAdd={imported.add} onClose={() => setImporting(false)} /> : null}
    {action ? <TokenAction key={`${action.mode}-${action.token}`} mode={action.mode} initial={action.token} rows={rows} network={network} label={look.label} approvalOrigin={approvalOrigin} onClose={() => setAction(null)} /> : null}
  </article>;
}

const SHORT: Record<string, string> = { "bsc-testnet": "BNB Chain", sepolia: "Ethereum", "tron-nile": "TRON" };
export function WalletBlocks({ wallet }: { wallet: Wallet }) {
  const prices = useSWR<Prices>("/api/public/prices", jsonFetch, { refreshInterval: 60000, shouldRetryOnError: false });
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [openNet, setOpenNet] = useState<string | null>(null);
  const onTotal = useState(() => (key: string, usd: number) => setTotals(t => (t[key] === usd ? t : { ...t, [key]: usd })))[0];
  const p = prices.data;
  const overall = wallet.networks.reduce((s, n) => s + (totals[n.network] ?? 0), 0);
  return <>
    <section className="iv-wb-summary iv-wb-center">
      <span className="iv-wb-summary-label">Overall balance</span>
      <strong>{p ? money(overall, "USD", p) : prices.error ? "Prices unavailable" : "…"}</strong>
      <small>{p ? `Across BNB Chain, Ethereum and TRON · Updated ${new Date(p.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Fetching live prices"}{wallet.complete ? "" : " · Some networks could not be read"}</small>
      <div className="iv-wb-nets" role="group" aria-label="Open a network">
        {wallet.networks.map(n => { const look = LOOK[n.network]; return <button type="button" key={n.network} className={`iv-wb-net iv-wb-${look?.tone}`} aria-expanded={openNet === n.network} onClick={() => setOpenNet(openNet === n.network ? null : n.network)}>
          <TokenLogo symbol={look?.mark ?? n.native.symbol} /><span><b>{SHORT[n.network] ?? n.name}</b><small>{p ? money(totals[n.network] ?? 0, "USD", p) : "—"}</small></span><i aria-hidden="true">{openNet === n.network ? "▴" : "▾"}</i>
        </button>; })}
      </div>
    </section>
    {wallet.networks.map(n => <NetworkBlock key={n.chainId} network={n} prices={p} open={openNet === n.network} onTotal={onTotal} />)}
  </>;
}
