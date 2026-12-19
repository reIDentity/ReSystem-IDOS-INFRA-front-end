"use client";
import Link from "next/link";
import { useState } from "react";
import type { ChainsResponse, MultichainQuoteResponse, MultichainWalletResponse, ProjectSupplyResponse } from "@/lib/platform/api.generated";
import { shortDisplay, units } from "@/lib/platform/money";
import { isOpen } from "@/lib/platform/multichain-view";
import { useResource } from "./PlatformProvider";
import { MultichainReview, type Command } from "./MultichainProduct";
import { TokenLogo } from "./WalletBlocks";

type Asset = "USDT" | "NATIVE";
type Option = { key: string; chainId: number; asset: Asset; symbol: string; network: string; networkKey: string; balance: string; enough: boolean | null; funded: boolean };
const PLAIN: Record<string, string> = { "bsc-testnet": "BNB Smart Chain", sepolia: "Ethereum", "tron-nile": "TRON" };
const atomic = (v: string | null | undefined): v is string => typeof v === "string" && /^[0-9]+$/.test(v);
const six = (v: string | null | undefined, places: number) => (!atomic(v) ? 0n : places >= 6 ? BigInt(v) / 10n ** BigInt(places - 6) : BigInt(v) * 10n ** BigInt(6 - places));

/** One cart line paid in place: the quantity comes from the cart, the coin is chosen here, reID approves. */
export function CartItemCheckout({ id, title, tone, quantity, onPaid }: { id: string; title: string; tone: string; quantity: number; onPaid: () => void }) {
  const supply = useResource<ProjectSupplyResponse>(`projects/${id}/supply`, 15000);
  const chains = useResource<ChainsResponse>("chains", 0);
  const wallet = useResource<MultichainWalletResponse>("multichain/wallet", 30000);
  const [now] = useState(() => Date.now());
  const [payKey, setPayKey] = useState<string | null>(null);
  const [command, setCommand] = useState<Command | null>(null);
  const s = supply.error ? undefined : supply.data;
  const current = s?.phases.find(p => p.status === "ACTIVE");
  const open = (s?.chains ?? []).filter(d => d.status === "DEPLOYED" && d.saleOpen);
  const live = (chains.data?.chains ?? []).filter(c => open.some(d => d.chainId === c.chainId));
  const cost = current ? BigInt(current.priceUsdtMicros) * BigInt(quantity) : null;
  const options: Option[] = live.flatMap(c => {
    const n = wallet.error ? undefined : wallet.data?.networks.find(x => x.chainId === c.chainId && x.status === "ok");
    const usdt = n ? six(n.usdt.balanceAtomic, n.usdt.decimals) : null;
    const coin = n && atomic(n.native.balanceAtomic) ? BigInt(n.native.balanceAtomic) : null;
    const network = PLAIN[c.network] ?? c.name;
    return [
      { key: `${c.chainId}:USDT`, chainId: c.chainId, asset: "USDT" as Asset, symbol: "USDT", network, networkKey: c.network, balance: usdt !== null ? `${units(usdt.toString(), 6, 2)} USDT` : "—", enough: usdt === null || cost === null ? null : usdt >= cost, funded: !!usdt && usdt > 0n },
      { key: `${c.chainId}:NATIVE`, chainId: c.chainId, asset: "NATIVE" as Asset, symbol: c.nativeSymbol, network, networkKey: c.network, balance: n && coin !== null ? `${units(coin.toString(), n.native.decimals, 4)} ${c.nativeSymbol}` : "—", enough: coin === null ? null : coin > 0n ? null : false, funded: !!coin && coin > 0n },
    ];
  });
  const pay = options.find(o => o.key === payKey) ?? options.find(o => o.asset === "USDT" && o.enough) ?? options.find(o => o.funded && o.enough !== false) ?? options[0];
  // Step 1 picks the network, step 2 the token on that network.
  const networks = live.map(c => ({ chainId: c.chainId, name: PLAIN[c.network] ?? c.name, coin: c.nativeSymbol }));
  const tokens = options.filter(o => o.chainId === pay?.chainId);
  const pickNetwork = (chainId: number) => { const same = options.filter(o => o.chainId === chainId); const keep = same.find(o => o.asset === pay?.asset); setPayKey((keep ?? same.find(o => o.enough) ?? same[0])?.key ?? null); };
  const saleOk = !!current && isOpen(current, now) && BigInt(current.available) >= BigInt(quantity);
  const quote = useResource<MultichainQuoteResponse>(pay && saleOk ? `projects/${id}/multichain-quote?chainId=${pay.chainId}&asset=${pay.asset}&quantity=${quantity}` : null, 15000);
  const q = !quote.error && quote.data?.quantity === String(quantity) && quote.data.asset === pay?.asset && quote.data.chainId === pay?.chainId ? quote.data : undefined;
  const canPay = !!(pay && q && pay.enough !== false);
  return (
    <div className={`ps-co ps-${tone}`}>
      <div className="ps-co-head"><strong>{title}</strong><span>{quantity} {quantity === 1 ? "block" : "blocks"} · {current ? `${units(current.priceUsdtMicros, 6)} USDT each` : "—"}</span></div>
      {!saleOk && s ? <p className="ps-co-warn">Only {current?.available ?? 0} blocks are on sale right now. Lower the quantity in your cart.</p> : null}
      {options.length ? <>
        <p className="ps-co-step"><b>1</b>Choose a network</p>
        <div className="ps-co-nets" role="radiogroup" aria-label={`Network for ${title}`}>
          {networks.map(n => <button type="button" role="radio" key={n.chainId} aria-checked={pay?.chainId === n.chainId} className={pay?.chainId === n.chainId ? "is-selected" : ""} onClick={() => pickNetwork(n.chainId)}><TokenLogo symbol={n.coin} /><span>{n.name}</span></button>)}
        </div>
        <p className="ps-co-step"><b>2</b>Choose a token</p>
        <div className="ps-co-pay" role="radiogroup" aria-label={`Pay ${title} with`}>
          {tokens.map(o => (
            <label key={o.key} className={`${pay?.key === o.key ? "is-selected" : ""} ${o.enough === false ? "is-short" : ""}`}>
              <input type="radio" name={`pay-${id}`} checked={pay?.key === o.key} onChange={() => setPayKey(o.key)} />
              <TokenLogo symbol={o.symbol} />
              <span><b>{o.symbol}</b><small>{o.asset === "USDT" ? "Stablecoin · 1 USDT ≈ 1 USD" : `${o.network} coin`}</small></span>
              <em>{o.balance}</em>
            </label>
          ))}
        </div>
      </> : <p className="iv-muted">{wallet.isLoading || chains.isLoading ? "Checking your balances…" : "No network is selling this project right now."}</p>}
      {pay?.enough === false ? <p className="ps-co-warn">Not enough {pay.symbol} on {pay.network}. <Link href={`/invest/deposit?network=${pay.networkKey}${pay.asset === "NATIVE" ? "&asset=fee" : ""}`}>Add money</Link></p> : null}
      <div className="ps-co-foot">
        <div><small>Total</small><b>{q ? `${shortDisplay(q.costDisplay)} ${q.symbol}` : quote.isLoading ? "Loading…" : "—"}</b>{q && q.symbol !== "USDT" ? <small>≈ {units(q.usdMicros, 6)} USDT · plus network fee</small> : <small>Plus a small network fee</small>}</div>
        <button type="button" className="ps-buy-btn" disabled={!canPay} onClick={() => pay && q && setCommand({ type: "BUY", projectId: id, chainId: pay.chainId, asset: pay.asset, quantity: String(quantity), amountAtomic: q.costAtomic })}>{q ? `Pay ${shortDisplay(q.costDisplay)} ${q.symbol}` : "Pay"}</button>
      </div>
      {command ? <MultichainReview command={command} network={pay?.network ?? ""} onClose={() => { setCommand(null); void supply.mutate(); void wallet.mutate(); onPaid(); }} /> : null}
    </div>
  );
}
