"use client";
import { DashboardProjectStory } from "./PublicProject";
import { DEMO_MODE } from "@/lib/demo";
import { demoApprove } from "@/lib/platform/demo-engine";
import { TokenLogo } from "./WalletBlocks";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type {
  ChainsResponse,
  MultichainPortfolioResponse,
  MultichainQuoteResponse,
  MultichainWalletResponse,
  ProjectSupplyResponse,
  TransactionResponse,
} from "@/lib/platform/api.generated";
import type { Project, ProjectState, RewardView } from "@/lib/platform/types";
import Link from "next/link";
import { mutate as revalidate } from "swr";
import { CART_COUNT_KEY, CART_STORE } from "./InvestorUI";
import { api, PlatformError } from "@/lib/platform/client";
import { percentage, safeApproval, shortDisplay, units, validWhole } from "@/lib/platform/money";
import { publicIpfsUrl } from "@/lib/platform/media";
import { useActionFeedback } from "../ActionFeedback";
import { usePlatform, useResource } from "./PlatformProvider";
import { announceCart, Asset as AssetIcon, DataState, InvestorShell, Modal, Panel, Tag } from "./InvestorUI";
import { ProjectOverview, SupplyTiles, type ProjectNetwork } from "./ProjectOverview";
import { isOpen, phasedView } from "@/lib/platform/multichain-view";
import { ShareAllocation } from "./ShareAllocation";
import { COMING_SOON_LABEL, COMING_SOON_NOTICE, formatShares, HNI_NOTICE, isComingSoon, KYC_NOTICE, lowestQuantity, meetsMinimum, minimumBlocks, purchaseNotice, unitsPerBlockOf } from "@/lib/platform/portal";
import { parseReferralCode, readReferralCookie } from "@/lib/referral-link";
import "./MultichainProduct.css";
import styles from "./ProjectPageDesign.module.css";

type Chain = ChainsResponse["chains"][number];
type PayOption = { key: string; chainId: number; asset: "USDT" | "NATIVE"; label: string; network: string; balance: string; enough: boolean | null; noFee: boolean; coin: string };
const PLAIN: Record<string, string> = { "bsc-testnet": "BNB Smart Chain", sepolia: "Ethereum", "tron-nile": "TRON" };
const plainNetwork = (key: string, name: string) => PLAIN[key] ?? name;
type Asset = "USDT" | "NATIVE";
export type Command = {
  type: "BUY" | "APPROVE_USDT" | "CLAIM";
  projectId: string;
  chainId: number;
  asset?: Asset;
  quantity?: string;
  amountAtomic?: string;
  referralCode?: string;
};

const STATUS: Record<string, string> = {
  CREATED: "Ready for your review",
  SUBMITTING: "Sending to reID",
  AWAITING_APPROVAL: "Waiting for your approval in reID",
  BROADCAST: "Received · processing on-chain",
  CONFIRMED: "Confirmed",
  INDEXED: "Confirmed and recorded",
  REJECTED: "Rejected in reID",
  FAILED: "Failed",
  EXPIRED: "Expired",
  RECONCILIATION_REQUIRED: "Being checked",
};
const FINAL = ["CONFIRMED", "INDEXED", "REJECTED", "FAILED", "EXPIRED"];
const validAtomic = (v: string | null | undefined): v is string => typeof v === "string" && /^[0-9]+$/.test(v);
const count = (v: string | null | undefined) => (validAtomic(v) ? units(v, 0) : "—");
const NO_REVENUE = { data: undefined as RewardView | undefined, isLoading: false, error: undefined, mutate: () => undefined };
const noSubscribe = () => () => undefined;
/** Payment opens as a popup (exchange-style); a Coming soon project shows its notice in place. */
function PayFrame({ modal, title, onClose, children }: { modal: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return modal ? <Modal title={title} onClose={onClose}>{children}</Modal> : <>{children}</>;
}
/** Puts the chosen blocks in the shared cart (same store as the home page cards); payment happens in the cart. */
function addToCart(id: string, quantity: number) {
  try { const cart = JSON.parse(window.localStorage.getItem(CART_STORE) || "{}"); window.localStorage.setItem(CART_STORE, JSON.stringify({ ...(cart && typeof cart === "object" ? cart : {}), [id]: quantity })); } catch { /* storage may be unavailable */ }
  void revalidate(CART_STORE); void revalidate(CART_COUNT_KEY);
}
const storedReferral = () => readReferralCookie(document.cookie);
function usdtSix(atomic: string | null, places: number) {
  if (!validAtomic(atomic)) return 0n;
  return places >= 6 ? BigInt(atomic) / 10n ** BigInt(places - 6) : BigInt(atomic) * 10n ** BigInt(6 - places);
}

export function MultichainProduct({ id }: { id: string }) {
  const project = useResource<Project>(`projects/${id}`);
  const supply = useResource<ProjectSupplyResponse>(`projects/${id}/supply`, 15000);
  const chains = useResource<ChainsResponse>("chains", 0);
  const portfolio = useResource<MultichainPortfolioResponse>("multichain/portfolio", 15000);
  const [now] = useState(() => Date.now());
  const deployments = supply.data?.chains.filter((d) => d.status === "DEPLOYED") ?? [];
  const live = (chains.data?.chains ?? []).filter((c) => deployments.some((d) => d.chainId === c.chainId));
  const wallet = useResource<MultichainWalletResponse>("multichain/wallet", 30000);
  const [payKey, setPayKey] = useState<string | null>(null);
  const { user, session, portal } = usePlatform();
  // The referral link code (cookie) is read after hydration; typing replaces it for this order.
  // With the Investment Portal flag off the checkout ignores it entirely.
  const storedCode = useSyncExternalStore(noSubscribe, storedReferral, () => null);
  const cookieCode = portal ? storedCode : null;
  const [typedCode, setTypedCode] = useState<string | null>(null);
  const [typedQuantity, setQuantity] = useState<string | null>(null);
  // A quantity chosen on the public block calculator arrives as ?qty=N (client only; the server renders the default).
  const linkedQuantity = useSyncExternalStore(noSubscribe, linkedQty, () => null);
  const current0 = supply.data?.phases.find((ph) => ph.status === "ACTIVE");
  const minBlocks = minimumBlocks(project.error ? undefined : project.data);
  const phaseRemaining = current0 && validAtomic(current0.available) ? BigInt(current0.available) : null;
  const lowest = lowestQuantity(minBlocks, phaseRemaining);
  const quantity = typedQuantity ?? linkedQuantity ?? lowest.toString();
  const costMicros = current0 && validWhole(quantity) ? BigInt(current0.priceUsdtMicros) * BigInt(quantity) : null;
  const options: PayOption[] = live
    .filter((c) => deployments.find((d) => d.chainId === c.chainId)?.saleOpen)
    .flatMap((c) => {
      const n = wallet.error ? undefined : wallet.data?.networks.find((x) => x.chainId === c.chainId && x.status === "ok");
      const usdt = n ? usdtSix(n.usdt.balanceAtomic, n.usdt.decimals) : null;
      const coin = n && validAtomic(n.native.balanceAtomic) ? BigInt(n.native.balanceAtomic) : null;
      const where = plainNetwork(c.network, c.name);
      return [
        { key: `${c.chainId}:USDT`, chainId: c.chainId, asset: "USDT" as Asset, label: `USDT on ${where}`, network: c.network, balance: n ? `You have ${units(usdt!.toString(), 6, 2)} USDT` : "Balance unavailable", enough: costMicros === null || usdt === null || !n ? null : usdt >= costMicros, noFee: coin === 0n, coin: c.nativeSymbol },
        { key: `${c.chainId}:NATIVE`, chainId: c.chainId, asset: "NATIVE" as Asset, label: `${c.nativeSymbol} on ${where}`, network: c.network, balance: n && coin !== null ? `You have ${units(coin.toString(), n.native.decimals, 4)} ${c.nativeSymbol}` : "Balance unavailable", enough: coin === null ? null : coin > 0n ? null : false, noFee: false, coin: c.nativeSymbol },
      ];
    });
  const funded = (o: PayOption) => o.enough !== false && !/^You have 0 /.test(o.balance) && o.balance !== "Balance unavailable";
  const pay = options.find((o) => o.key === payKey) ?? options.find((o) => o.asset === "USDT" && o.enough) ?? options.find(funded) ?? options.find((o) => o.asset === "USDT") ?? options[0];
  const chain: Chain | undefined = live.find((c) => c.chainId === pay?.chainId) ?? live[0];
  const deployment = deployments.find((d) => d.chainId === chain?.chainId);
  const asset: Asset = pay?.asset ?? "USDT";
  const [command, setCommand] = useState<Command | null>(null);
  const [added, setAdded] = useState(0);
  const [paying, setPaying] = useState(false);
  const p = project.error ? undefined : project.data;
  const s = supply.error ? undefined : supply.data;
  const current = s?.phases.find((ph) => ph.status === "ACTIVE");
  const view = s ? phasedView(s, now) : undefined;
  const anyOpen = deployments.some((d) => d.saleOpen);
  // Coming soon (with or without the Investment Portal flag): no quantity, payment or buy controls.
  const comingSoon = isComingSoon(p);
  const saleLimit = !s ? null : comingSoon || !current || !isOpen(current, now) || !deployment?.saleOpen ? 0n : BigInt(current.available);
  const valid = validWhole(quantity);
  const minimumOk = valid && meetsMinimum(BigInt(quantity), minBlocks, phaseRemaining);
  const allowed = minimumOk && saleLimit !== null && BigInt(quantity) <= saleLimit;
  const editingCode = portal && typedCode !== null;
  const referralCode = parseReferralCode(editingCode ? typedCode : cookieCode);
  const codeInvalid = editingCode && typedCode !== "" && !referralCode;
  const sessionUser = session?.user as ({ kycRequired?: unknown; isHni?: unknown } & NonNullable<typeof session>["user"]) | null | undefined;
  const notice = purchaseNotice({ listingStatus: p?.listingStatus, kycStatus: sessionUser?.kycStatus ?? user.kycStatus, requiresHni: current?.requiresHni, kycRequired: sessionUser?.kycRequired, isHni: sessionUser?.isHni }, portal);
  const quote = useResource<MultichainQuoteResponse>(
    chain && allowed ? `projects/${id}/multichain-quote?chainId=${chain.chainId}&asset=${asset}&quantity=${quantity}` : null,
    15000,
  );
  const q = !quote.error && quote.data?.quantity === quantity && quote.data.asset === asset && quote.data.chainId === chain?.chainId ? quote.data : undefined;
  const holding = portfolio.error ? undefined : portfolio.data?.items.find((i) => i.projectId === id);
  const perBlock = unitsPerBlockOf(holding) !== 1 ? unitsPerBlockOf(holding) : unitsPerBlockOf(p);
  const shares = (v: string | null | undefined) => (validAtomic(v) ? formatShares(v, perBlock) : "—");
  const owned = holding && validAtomic(holding.totalShares) && BigInt(holding.totalShares) > 0n;
  const claimable = holding ? holding.chains.reduce((total, h) => total + usdtSix(h.claimableAtomic, h.usdtDecimals), 0n) : 0n;
  const state: ProjectState | undefined = s ? { totalSupply: s.sold, remainingSupply: s.available, maxFractions: s.maxFractions, saleOpen: anyOpen, purchasePaused: false, fundingPaused: false, headBlock: "", source: "multichain" } : undefined;
  const networks: ProjectNetwork[] = live.map((c) => {
    const d = deployments.find((item) => item.chainId === c.chainId);
    return { chainId: c.chainId, name: c.name, nativeSymbol: c.nativeSymbol, contract: d?.contract ?? null, explorerUrl: d?.explorerUrl ?? null };
  });
  const documents = p?.media?.filter((media) => media.mimeType === "application/pdf" && /^[a-zA-Z0-9]{32,120}$/.test(media.cid)) || [];
  const issuedPercent = s ? percentage(s.sold, s.maxFractions) : "—";
  const canBuy = Boolean(chain && allowed && q && pay && pay.enough !== false && !(pay.asset === "USDT" && pay.noFee) && !codeInvalid && !comingSoon);
  function adjust(change: bigint) {
    const next = (valid ? BigInt(quantity) : 0n) + change;
    if (next >= lowest && (change < 0n || (saleLimit !== null && next <= saleLimit))) setQuantity(next.toString());
  }

  return (
    <InvestorShell page="product" title={p?.title || "Project details"} subtitle="One project, available on several networks. Shares bought on any network come from the same supply.">
      <DataState loading={project.isLoading || supply.isLoading} error={project.error || supply.error} onRetry={() => { void project.mutate(); void supply.mutate(); }} />
      <div className={`iv-product-detail iv-pd-page ${styles.content}`}>
        <DashboardProjectStory id={id} buy={{ qty: valid ? Number(quantity) : 0, onQty: (n) => setQuantity(String(n)), panel: (
              <div className="es-buy-wrap">
              <div className="es-cart-actions">{comingSoon ? null : <div className="es-cart-buttons">
                <button type="button" className="iv-button iv-full" disabled={!minimumOk || saleLimit === 0n} onClick={() => { addToCart(id, Number(quantity)); setAdded(Number(quantity)); announceCart(p?.title ?? "this project", Number(quantity)); }}>{added === Number(quantity) ? `✓ In cart · ${quantity}` : "Add to cart"}</button>
                <button type="button" className="iv-button iv-primary iv-full" disabled={!minimumOk || saleLimit === 0n} onClick={() => { addToCart(id, Number(quantity)); setAdded(Number(quantity)); setPaying(true); }}>Buy now →</button>
              </div>}{added && !comingSoon ? <Link className="es-go-cart" href="/invest/cart">Go to cart →</Link> : null}</div>
              {comingSoon || paying ? <PayFrame modal={!comingSoon} title={`Pay for ${p?.title ?? "this project"}`} onClose={() => setPaying(false)}>
              <div className="iv-order-summary iv-dashboard-buy es-pay-card">
                {comingSoon ? null : <>
                {!valid ? <p className="iv-form-error" role="alert">Enter a whole share quantity greater than zero.</p> : !minimumOk ? <p className="iv-form-error" role="alert">{phaseRemaining !== null && phaseRemaining < BigInt(minBlocks) ? `Only ${units(String(phaseRemaining), 0)} shares remain in this phase, so this purchase must be exactly ${units(String(phaseRemaining), 0)}.` : `The minimum purchase for this project is ${minBlocks} ${minBlocks === 1 ? "share" : "shares"}.`}</p> : saleLimit !== null && saleLimit > 0n && !allowed ? <p className="iv-form-error">Choose up to {units(String(saleLimit), 0)} shares.</p> : null}
                </>}
                {comingSoon ? null : <>
                <div className="iv-checkout-pay">
                <p className="iv-eyebrow">Pay from your wallet</p>
                {options.length ? (
                  <div className="iv-pay-options" role="radiogroup" aria-label="Pay with">
                    {options.map((o) => {
                      const symbol = o.asset === "USDT" ? "USDT" : o.coin;
                      const network = o.label.split(" on ").slice(1).join(" on ") || o.network;
                      return (
                        <label key={o.key} className={`${pay?.key === o.key ? "is-selected" : ""} ${o.enough === false ? "is-short" : ""}`}>
                          <input type="radio" name="pay-with" checked={pay?.key === o.key} onChange={() => setPayKey(o.key)} />
                          <TokenLogo symbol={symbol} />
                          <span><strong>{symbol}</strong><small>{network}</small></span>
                          <span className="iv-pay-balance"><b>{o.balance.replace(/^You have /, "")}</b>{o.enough === false ? <Link href={`/invest/deposit?network=${o.network}${o.asset === "NATIVE" ? "&asset=fee" : ""}`} className="iv-pay-add">Add money</Link> : <small>Available</small>}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="iv-muted">{wallet.isLoading ? "Checking your balances…" : "No network is selling this project right now."}</p>
                )}
                {pay?.asset === "USDT" && pay.noFee ? <p className="iv-pay-note">You also need a little {pay.coin} for the network fee. <Link href={`/invest/deposit?network=${pay.network}&asset=fee`}>Add {pay.coin}</Link></p> : null}
                </div>
                </>}
                <div className="iv-checkout-summary">
                {comingSoon ? null : <>
                <p className="iv-eyebrow">Order summary</p>
                <dl>
                  <div><dt>Shares</dt><dd>{valid ? count(quantity) : "—"}</dd></div>
                  <div><dt>Price per share</dt><dd>{current ? `${units(current.priceUsdtMicros, 6)} USDT` : "—"}</dd></div>
                  {cookieCode || editingCode ? (
                    <div>
                      <dt>Referral code</dt>
                      <dd>{editingCode ? <input className="iv-input" aria-label="Referral code" autoComplete="off" spellCheck={false} maxLength={16} value={typedCode} onChange={(event) => setTypedCode(event.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 16))} /> : <>{cookieCode} <button type="button" className="iv-text-link" onClick={() => setTypedCode(cookieCode ?? "")}>Change</button></>}</dd>
                    </div>
                  ) : null}
                </dl>
                {portal && !cookieCode && !editingCode && saleLimit !== null && saleLimit > 0n ? <button type="button" className="iv-text-link" onClick={() => setTypedCode("")}>Add a referral code</button> : null}
                {codeInvalid ? <p className="iv-form-error" role="alert">Enter a referral code of 6 to 16 letters or numbers, or leave it empty.</p> : null}
                <div className="iv-order-total">
                  <span>TOTAL</span>
                  <div>
                    <strong aria-live="polite" aria-busy={quote.isLoading}>{q ? `${shortDisplay(q.costDisplay)} ${q.symbol}` : quote.isLoading ? "Loading…" : "—"}</strong>
                    <small>{q ? (q.symbol === "USDT" ? `Plus a small network fee in ${chain?.nativeSymbol}` : `${units(q.usdMicros, 6)} USDT at today's rate · plus a small network fee`) : saleLimit === 0n ? "Not on sale right now" : "Choose how many shares"}</small>
                  </div>
                </div>
                <DataState error={quote.error} onRetry={() => void quote.mutate()} />
                </>}
                {comingSoon ? <Tag tone="neutral">{COMING_SOON_LABEL}</Tag> : <button className="iv-button iv-primary iv-full" disabled={!canBuy} onClick={() => chain && q && setCommand({ type: "BUY", projectId: id, chainId: chain.chainId, asset, quantity, amountAtomic: q.costAtomic, ...(referralCode ? { referralCode } : {}) })}>{q && valid ? `Buy ${count(quantity)} ${quantity === "1" ? "share" : "shares"} · ${shortDisplay(q.costDisplay)} ${q.symbol}` : "Buy shares"}</button>}
                <p className="iv-muted">{notice === "coming_soon" ? COMING_SOON_NOTICE : saleLimit === 0n ? (current && !anyOpen ? "Sales haven't opened yet." : "There are no shares on sale now.") : notice === "kyc" ? KYC_NOTICE : notice === "hni" ? <>{HNI_NOTICE} <Link className="iv-text-link" href="/invest/support">Contact support</Link> to join the waitlist.</> : "You'll approve the payment in your reID app. The first USDT payment on a network asks you to approve twice."}</p>
                <small>Returns depend on future revenue. Review the exact transaction before signing.</small>
                </div>
              </div>
              </PayFrame> : null}
              </div>
        ) }} />

        {owned && holding ? (
          <section className="es-own" aria-label="Your shares on each network">
            <div className="es-own-head">
              <div><small>You own</small><strong>{shares(holding.totalShares)} {holding.totalShares === "1" ? "block" : "blocks"}</strong>{current ? <span>≈ ${(Number(shares(holding.totalShares).replace(/,/g, "")) * Number(current.priceUsdtMicros) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} at Private Seed price</span> : null}</div>
              <Link className="iv-button" href="/invest/portfolio">My portfolio →</Link>
            </div>
            <div className="es-own-grid">
              {holding.chains.map((h) => {
                const c = chains.data?.chains.find((x) => x.chainId === h.chainId);
                const claim = validAtomic(h.claimableAtomic) ? Number(units(h.claimableAtomic, h.usdtDecimals, 6).replace(/,/g, "")) : 0;
                const wallet = h.network.startsWith("tron") ? portfolio.data?.tronWallet : portfolio.data?.wallet;
                return (
                  <article className="es-own-card" key={h.chainId}>
                    <div className="es-own-net"><TokenLogo symbol={c?.nativeSymbol ?? "?"} /><div><b>{plainNetwork(h.network, c?.name ?? h.network)}</b>{wallet ? <small className="mono">{wallet.slice(0, 6)}…{wallet.slice(-4)}</small> : null}</div></div>
                    <dl><div><dt>Blocks</dt><dd>{shares(h.shares)}</dd></div><div><dt>Ready to claim</dt><dd className={claim > 0 ? "is-up" : ""}>${claim.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div></dl>
                    {claim > 0 ? <button type="button" className="iv-button iv-primary iv-full" onClick={() => setCommand({ type: "CLAIM", projectId: id, chainId: h.chainId })}>Claim</button> : <small className="es-own-note">Income starts 20 Feb 2027</small>}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
      {command ? (
        <MultichainReview
          command={command}
          network={live.find((c) => c.chainId === command.chainId)?.name ?? ""}
          onClose={() => {
            setCommand(null);
            void supply.mutate();
            void portfolio.mutate();
            void quote.mutate();
          }}
        />
      ) : null}
    </InvestorShell>
  );
}

type Step = { command: Command; intent: TransactionResponse | null; error: string };
const DONE = ["CONFIRMED", "INDEXED"];

function stepLabel(command: Command) {
  if (command.type === "APPROVE_USDT") return "Allow payment (first time only)";
  if (command.type === "CLAIM") return "Claim your revenue";
  return `Buy ${command.quantity} ${command.quantity === "1" ? "share" : "shares"}`;
}

export function MultichainReview({ command, network, onClose }: { command: Command; network: string; onClose: () => void }) {
  const { approvalOrigin } = usePlatform();
  const { notify } = useActionFeedback();
  const [steps, setSteps] = useState<Step[]>([{ command, intent: null, error: "" }]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const keys = useRef(new Map<string, string>());
  const started = useRef(false);
  const step = steps[index];
  const id = step?.intent?.id;
  const status = step?.intent?.status;
  const finished = steps.every((s) => s.intent && DONE.includes(s.intent.status));

  function update(i: number, patch: Partial<Step>) {
    setSteps((current) => current.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  }

  async function start(i: number, list: Step[], retry = false) {
    const item = list[i];
    const name = `${i}:${item.command.type}`;
    if (retry || !keys.current.has(name)) keys.current.set(name, crypto.randomUUID());
    setBusy(true);
    update(i, { error: "" });
    try {
      const prepared = await api<TransactionResponse>("multichain/transactions", { method: "POST", body: item.command, idempotencyKey: keys.current.get(name)! });
      update(i, { intent: prepared });
      const sent = prepared.status === "CREATED" ? await api<TransactionResponse>(`multichain/transactions/${prepared.id}/submit`, { method: "POST" }) : prepared;
      update(i, { intent: sent });
    } catch (e) {
      if (e instanceof PlatformError && e.code === "MC_APPROVE_USDT" && item.command.type === "BUY" && item.command.amountAtomic && !list.some((s) => s.command.type === "APPROVE_USDT")) {
        const allow: Step = { command: { type: "APPROVE_USDT", projectId: item.command.projectId, chainId: item.command.chainId, amountAtomic: item.command.amountAtomic }, intent: null, error: "" };
        const next = [...list.slice(0, i), allow, ...list.slice(i)];
        setSteps(next);
        setIndex(i);
        setBusy(false);
        await start(i, next);
        return;
      }
      update(i, { error: e instanceof Error ? e.message : "This couldn't be started. Try again." });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start(0, steps);
  });

  useEffect(() => {
    if (!id || !status || FINAL.includes(status) || status === "CREATED") return;
    const timer = window.setInterval(async () => {
      try {
        const next = await api<TransactionResponse>(`multichain/transactions/${id}`);
        update(index, { intent: next });
        if (next.status === status || !FINAL.includes(next.status)) return;
        if (DONE.includes(next.status)) {
          if (index + 1 < steps.length) {
            setIndex(index + 1);
            void start(index + 1, steps);
          } else notify(steps[index].command.type === "CLAIM" ? "Revenue claimed." : "Done. Your shares are in your wallet.", { kind: "success" });
        } else update(index, { error: STATUS[next.status] ?? "This didn't go through." });
      } catch {
        return;
      }
    }, DEMO_MODE ? 900 : 4000);
    return () => window.clearInterval(timer);
  });

  const title = command.type === "BUY" ? `Buy ${command.quantity} ${command.quantity === "1" ? "share" : "shares"}` : command.type === "APPROVE_USDT" ? "Allow USDT" : "Claim revenue";
  const url = step?.intent ? (DEMO_MODE && step.intent.approvalUrl ? step.intent.approvalUrl : safeApproval(step.intent.approvalUrl, approvalOrigin)) : null;
  useEffect(() => {
    if (!DEMO_MODE || status !== "AWAITING_APPROVAL" || !id) return;
    const t = window.setTimeout(() => void demoApprove(id), 6000);
    return () => window.clearTimeout(t);
  }, [id, status]);
  return (
    <Modal title={title} onClose={onClose}>
      <ol className="iv-flow-steps">
        {steps.map((s, n) => {
          const state = s.intent && DONE.includes(s.intent.status) ? "done" : s.error ? "failed" : n === index ? "active" : "waiting";
          return (
            <li key={`${n}:${s.command.type}`} className={`is-${state}`}>
              <span aria-hidden="true">{state === "done" ? "✓" : n + 1}</span>
              <div><strong>{stepLabel(s.command)}</strong>{state === "done" ? <small>Done</small> : state === "active" ? <small>{s.intent ? STATUS[s.intent.status] ?? s.intent.status : "Getting ready…"}</small> : null}</div>
            </li>
          );
        })}
      </ol>
      {finished ? (
        <div className="iv-flow-done" role="status">
          <strong>{command.type === "CLAIM" ? "Your revenue is on its way to your wallet." : `All done. Your shares are in your reID wallet on ${network}.`}</strong>
          <button type="button" className="iv-button iv-primary" onClick={onClose}>Close</button>
        </div>
      ) : step?.error ? (
        <div className="iv-flow-error" role="alert">
          <p>{step.error}</p>
          <button type="button" className="iv-button iv-primary" disabled={busy} onClick={() => void start(index, steps, true)}>Try again</button>
        </div>
      ) : status === "AWAITING_APPROVAL" && url ? (
        <div className="iv-flow-approve">
          <p><strong>Approve with your email.</strong> Open the approval page, confirm with the code we send to your email, then review and approve the transaction. This window updates by itself.</p>
          <a className="iv-button iv-primary" href={url} target="_blank" rel="noopener noreferrer" onClick={DEMO_MODE && id ? (e) => { e.preventDefault(); void demoApprove(id); } : undefined}>Approve with email</a>
        </div>
      ) : status === "BROADCAST" ? (
        <div className="iv-flow-processing" role="status" aria-live="polite">
          <span className="iv-flow-spinner" aria-hidden="true" />
          <div>
            <strong>{command.type === "BUY" ? "We received your funds" : command.type === "APPROVE_USDT" ? "We received your approval" : "We received your claim"}</strong>
            <p>{command.type === "BUY" ? "Your purchase is now processing on-chain. This usually takes under a minute, and your shares will appear in your reID wallet automatically." : command.type === "APPROVE_USDT" ? "It's now processing on-chain. Your purchase continues automatically once it's confirmed." : "It's now processing on-chain. Your revenue will arrive in your reID wallet automatically."}</p>
          </div>
        </div>
      ) : status === "SUBMITTING" ? (
        <p className="iv-muted" role="status">Sending your request to reID…</p>
      ) : (
        <p className="iv-muted" role="status">Getting things ready…</p>
      )}
      {step?.intent?.explorerUrl ? <p><a href={step.intent.explorerUrl} target="_blank" rel="noreferrer">View on the network explorer</a></p> : null}
    </Modal>
  );
}

function linkedQty(): string | null { const q = new URLSearchParams(window.location.search).get("qty"); return q && /^[1-9]\d{0,5}$/.test(q) ? q : null; }
