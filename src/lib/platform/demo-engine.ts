"use client";
/**
 * In-browser demo backend (DEMO_MODE only). Answers the same /api/platform paths the dashboard uses.
 * Project data, chains and supply are read live (anonymously) from the platform; wallet, holdings,
 * activity, transactions, dividends, notifications and support are simulated and kept in localStorage.
 */
import { DEMO_COOKIE, decodeDemoIdentity, demoUserId, demoWallet } from "../demo";
import { snapshotFor } from "./demo-snapshot";

type Net = { chainId: number; network: string; name: string; native: string; nativeDecimals: number; usdtDecimals: number; explorer: string };
const NETS: Net[] = [
  { chainId: 97, network: "bsc-testnet", name: "BNB Smart Chain Testnet", native: "BNB", nativeDecimals: 18, usdtDecimals: 18, explorer: "https://testnet.bscscan.com" },
  { chainId: 11155111, network: "sepolia", name: "Ethereum Sepolia", native: "ETH", nativeDecimals: 18, usdtDecimals: 6, explorer: "https://sepolia.etherscan.io" },
  { chainId: 3448148188, network: "tron-nile", name: "TRON Nile", native: "TRX", nativeDecimals: 6, usdtDecimals: 6, explorer: "https://nile.tronscan.org/#" },
];
const net = (chainId: number) => NETS.find(n => n.chainId === chainId) ?? NETS[0];
const pow = (d: number) => 10n ** BigInt(d);
const toAtomic = (amount: number, decimals: number) => (BigInt(Math.round(amount * 1e6)) * pow(decimals)) / 1000000n;
const display = (atomic: bigint, decimals: number, places = 6) => {
  const whole = atomic / pow(decimals), frac = atomic % pow(decimals);
  const f = frac.toString().padStart(decimals, "0").slice(0, places).replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${f ? `.${f}` : ""}`;
};

type Holding = { projectId: string; title: string; chainId: number; shares: string; claimable: string; claimed: string };
type Activity = { id: string; type: "BUY" | "APPROVE_USDT" | "CLAIM" | "TRANSFER_IN" | "TRANSFER_OUT"; status: "pending" | "confirmed" | "failed"; source: "app"; chainId: number; network: string; projectId: string | null; projectTitle: string | null; quantity: string | null; asset: "USDT" | "NATIVE" | null; amountAtomic: string | null; decimals: number | null; symbol: string | null; txHash: string | null; explorerUrl: string | null; at: string };
type Tx = { id: string; status: string; command: Record<string, unknown>; chainId: number; createdAt: string; title?: string };
type Ticket = { id: string; subject: string; status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"; createdAt: string; updatedAt: string; messages: { id: string; ticketId: string; authorId: string; body: string; createdAt: string; author?: { id: string; name: string } | null }[] };
type Note = { id: string; userId: string; eventKey: string; title: string; body: string; href: string; readAt: string | null; createdAt: string };
type State = { balances: Record<string, { usdt: string; native: string }>; holdings: Holding[]; activity: Activity[]; txs: Tx[]; tickets: Ticket[]; notes: Note[] };

function identity() {
  const raw = typeof document === "undefined" ? null : document.cookie.split("; ").find(c => c.startsWith(`${DEMO_COOKIE}=`))?.slice(DEMO_COOKIE.length + 1);
  // The cookie value is URL-encoded once more by the response, so decode both layers.
  let value = raw ?? null;
  try { if (value) value = decodeURIComponent(value); } catch { /* keep */ }
  return decodeDemoIdentity(value) ?? decodeDemoIdentity(raw ?? null) ?? { name: "Investor" };
}
const key = () => `es_demo_v1:${demoUserId(identity().name)}`;
function fresh(): State {
  const balances: State["balances"] = {};
  for (const n of NETS) balances[n.chainId] = { usdt: toAtomic(10000, n.usdtDecimals).toString(), native: toAtomic(n.native === "TRX" ? 20000 : n.native === "BNB" ? 5 : 2, n.nativeDecimals).toString() };
  return { balances, holdings: [], activity: [], txs: [], tickets: [], notes: [{ id: rid(), userId: "demo", eventKey: "welcome", title: "Welcome to Exclusive Seed", body: "Your investor wallet is ready. Choose your blocks to get started.", href: "/invest/home", readAt: null, createdAt: new Date().toISOString() }] };
}
function load(): State { try { const s = JSON.parse(localStorage.getItem(key()) || "null"); return s && s.balances ? s : fresh(); } catch { return fresh(); } }
function save(s: State) { try { localStorage.setItem(key(), JSON.stringify(s)); } catch { /* storage full or blocked */ } }
function rid() { return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
const hash = () => `0x${Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("")}`;

class DemoError extends Error { status: number; code?: string; constructor(message: string, status = 400, code?: string) { super(message); this.status = status; this.code = code; } }
export { DemoError };

async function passthrough<T>(path: string): Promise<T> {
  try {
    const r = await fetch(`/api/platform/${path}`, { credentials: "omit", cache: "no-store", headers: { Accept: "application/json" } });
    if (r.ok) return await r.json() as T;
  } catch { /* use the snapshot below */ }
  const snap = snapshotFor(path);
  if (snap) return snap as T;
  throw new DemoError("This item is no longer available.", 404);
}
async function prices(): Promise<Record<string, number>> {
  try { const r = await fetch("/api/public/prices"); if (r.ok) return await r.json(); } catch { /* fall back */ }
  return { BNB: 600, ETH: 3000, TRX: 0.25, USDT: 1 };
}
type Supply = { phases: { status: string; name: string; number?: number; whitelist?: boolean; available: string; priceUsdtMicros: string }[]; chains: { chainId: number; contract?: string | null }[] };

async function quote(projectId: string, q: URLSearchParams) {
  const chainId = Number(q.get("chainId")), asset = q.get("asset") === "NATIVE" ? "NATIVE" : "USDT", quantity = q.get("quantity") ?? "1";
  const n = net(chainId);
  const supply = await passthrough<Supply>(`projects/${projectId}/supply`);
  const phase = supply.phases.find(p => p.status === "ACTIVE");
  if (!phase) throw new DemoError("This project is not on sale right now.");
  const usdMicros = BigInt(phase.priceUsdtMicros) * BigInt(quantity);
  let costAtomic: bigint, decimals: number, symbol: string, nativeUsdMicros: string | null = null;
  if (asset === "USDT") { decimals = n.usdtDecimals; symbol = "USDT"; costAtomic = (usdMicros * pow(decimals)) / 1000000n; }
  else {
    const p = (await prices())[n.native] || 1;
    decimals = n.nativeDecimals; symbol = n.native; nativeUsdMicros = String(Math.round(p * 1e6));
    costAtomic = (usdMicros * pow(decimals)) / BigInt(Math.max(1, Math.round(p * 1e6)));
  }
  return { projectId, chainId, network: n.network, contract: supply.chains.find(c => c.chainId === chainId)?.contract ?? "", phase: { number: phase.number ?? 1, name: phase.name, whitelist: !!phase.whitelist }, whitelisted: true, asset, quantity, available: phase.available, priceUsdtMicros: phase.priceUsdtMicros, usdMicros: usdMicros.toString(), costAtomic: costAtomic.toString(), costDisplay: display(costAtomic, decimals), symbol, decimals, nativeUsdMicros, rateSource: asset === "NATIVE" ? "Live market price" : null, validForSeconds: 60 };
}

function txView(t: Tx) {
  const n = net(t.chainId), w = demoWallet(identity().name);
  const c = t.command as { asset?: string; amountAtomic?: string; quantity?: string };
  return { id: t.id, status: t.status, command: t.command, walletAddress: n.network === "tron-nile" ? w.tron : w.evm, chainId: t.chainId, network: n.name, explorerUrl: null, signerMode: "WALLET", transaction: null, review: { asset: c.asset ?? null, amountAtomic: c.amountAtomic ?? null, quantity: c.quantity ?? null, recipient: null, spender: null }, approvalUrl: t.status === "AWAITING_APPROVAL" ? `https://app.reidentity.net/approve?request=${t.id.slice(0, 8).toUpperCase()}` : null, txHash: null, receipt: null, errorCode: null, expiresAt: new Date(Date.now() + 15 * 60000).toISOString() };
}

async function projectTitle(id: string) { try { return (await passthrough<{ title: string }>(`projects/${id}`)).title; } catch { return "Project"; } }

/** Approve a pending demo transaction (stands in for approving in the reID app). */
export async function demoApprove(id: string): Promise<void> {
  const s = load(); const t = s.txs.find(x => x.id === id);
  if (!t || t.status !== "AWAITING_APPROVAL") return;
  const c = t.command as { type: string; projectId: string; chainId: number; asset?: "USDT" | "NATIVE"; quantity?: string; amountAtomic?: string };
  const n = net(c.chainId), bal = s.balances[c.chainId], now = new Date().toISOString(), tx = hash();
  const base = { id: rid(), status: "confirmed" as const, source: "app" as const, chainId: n.chainId, network: n.network, txHash: tx, explorerUrl: `${n.explorer}/tx/${tx}`, at: now };
  if (c.type === "BUY") {
    const cost = BigInt(c.amountAtomic ?? "0"), field = c.asset === "NATIVE" ? "native" : "usdt";
    if (BigInt(bal[field]) < cost) { t.status = "FAILED"; save(s); return; }
    bal[field] = (BigInt(bal[field]) - cost).toString();
    const title = t.title ?? await projectTitle(c.projectId);
    let h = s.holdings.find(x => x.projectId === c.projectId && x.chainId === c.chainId);
    if (!h) { h = { projectId: c.projectId, title, chainId: c.chainId, shares: "0", claimable: "0", claimed: "0" }; s.holdings.push(h); }
    h.shares = (BigInt(h.shares) + BigInt(c.quantity ?? "1")).toString();
    // Demo dividend so the Claim flow can be tried: 2% of the purchase, in USDT.
    const usd = c.asset === "NATIVE" ? 0n : cost * 1000000n / pow(n.usdtDecimals);
    const usdMicros = usd || BigInt(Math.round(Number(c.quantity ?? "1") * 25 * 1e6));
    h.claimable = (BigInt(h.claimable) + (usdMicros * pow(n.usdtDecimals) / 1000000n) / 50n).toString();
    s.activity.unshift({ ...base, type: "BUY", projectId: c.projectId, projectTitle: title, quantity: c.quantity ?? "1", asset: c.asset ?? "USDT", amountAtomic: cost.toString(), decimals: c.asset === "NATIVE" ? n.nativeDecimals : n.usdtDecimals, symbol: c.asset === "NATIVE" ? n.native : "USDT" });
    s.notes.unshift({ id: rid(), userId: "demo", eventKey: "buy", title: `You bought ${c.quantity} ${c.quantity === "1" ? "block" : "blocks"} of ${title}`, body: `Paid ${display(cost, c.asset === "NATIVE" ? n.nativeDecimals : n.usdtDecimals)} ${c.asset === "NATIVE" ? n.native : "USDT"} on ${n.name}.`, href: "/invest/earnings", readAt: null, createdAt: now });
  } else if (c.type === "CLAIM") {
    const h = s.holdings.find(x => x.projectId === c.projectId && x.chainId === c.chainId);
    const amt = h ? BigInt(h.claimable) : 0n;
    if (h && amt > 0n) {
      h.claimable = "0"; h.claimed = (BigInt(h.claimed) + amt).toString(); bal.usdt = (BigInt(bal.usdt) + amt).toString();
      s.activity.unshift({ ...base, type: "CLAIM", projectId: c.projectId, projectTitle: h.title, quantity: null, asset: "USDT", amountAtomic: amt.toString(), decimals: n.usdtDecimals, symbol: "USDT" });
      s.notes.unshift({ id: rid(), userId: "demo", eventKey: "claim", title: `Dividends claimed from ${h.title}`, body: `${display(amt, n.usdtDecimals)} USDT added to your wallet on ${n.name}.`, href: "/invest/wallet", readAt: null, createdAt: now });
    }
  }
  t.status = "CONFIRMED"; save(s);
}
export function demoReject(id: string) { const s = load(); const t = s.txs.find(x => x.id === id); if (t && t.status === "AWAITING_APPROVAL") { t.status = "REJECTED"; save(s); } }

/** Simulated deposit (Add money) into the demo wallet. */
export function demoDeposit(chainId: number, asset: "USDT" | "NATIVE", amount: number) {
  const s = load(), n = net(chainId), bal = s.balances[chainId], tx = hash();
  const atomic = toAtomic(amount, asset === "USDT" ? n.usdtDecimals : n.nativeDecimals);
  if (asset === "USDT") bal.usdt = (BigInt(bal.usdt) + atomic).toString(); else bal.native = (BigInt(bal.native) + atomic).toString();
  s.activity.unshift({ id: rid(), type: "TRANSFER_IN", status: "confirmed", source: "app", chainId, network: n.network, projectId: null, projectTitle: null, quantity: null, asset, amountAtomic: atomic.toString(), decimals: asset === "USDT" ? n.usdtDecimals : n.nativeDecimals, symbol: asset === "USDT" ? "USDT" : n.native, txHash: tx, explorerUrl: `${n.explorer}/tx/${tx}`, at: new Date().toISOString() });
  save(s);
}
export function demoReset() { try { localStorage.removeItem(key()); } catch { /* ignore */ } }

export async function demoApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const [route, qs = ""] = path.split("?");
  const q = new URLSearchParams(qs);
  const body = typeof options.body === "string" ? JSON.parse(options.body || "{}") : {};
  const me = identity(), w = demoWallet(me.name), uid = demoUserId(me.name);
  await new Promise(r => setTimeout(r, method === "GET" ? 120 : 350));

  if (route === "auth/session") return { authenticated: true, kind: "investor", csrfToken: "demo", capabilities: { directProjectPublication: false, platformSigner: null, walletSigning: true, platformSignerCosign: null }, user: { id: uid, kind: "investor", username: me.name, name: me.name, walletAddress: w.evm, wallet: w.evm, kycStatus: "approved", walletProvider: "reid", permissions: [] } } as T;
  if (route === "auth/logout") { await fetch("/api/demo/session", { method: "DELETE" }); return undefined as T; }
  if (method === "GET" && (route === "chains" || /^projects(\/[^/]+)?(\/(supply|chain|phases|revenue))?$/.test(route) && !route.endsWith("multichain-quote"))) return passthrough<T>(path);
  const quoteMatch = route.match(/^projects\/([^/]+)\/multichain-quote$/);
  if (quoteMatch) return quote(quoteMatch[1], q) as T;

  const s = load();
  if (route === "multichain/wallet") {
    let total = 0n;
    const networks = NETS.map(n => { const b = s.balances[n.chainId]; total += BigInt(b.usdt) * 1000000n / pow(n.usdtDecimals); return { chainId: n.chainId, network: n.network, name: n.name, address: n.network === "tron-nile" ? w.tron : w.evm, explorerUrl: `${n.explorer}/address/${n.network === "tron-nile" ? w.tron : w.evm}`, status: "ok", native: { symbol: n.native, decimals: n.nativeDecimals, balanceAtomic: b.native }, usdt: { address: "demo-usdt", decimals: n.usdtDecimals, balanceAtomic: b.usdt } }; });
    return { wallet: w.evm, tronWallet: w.tron, readAt: new Date().toISOString(), usdtTotalAtomic: total.toString(), usdtTotalDecimals: 6, complete: true, networks, comingSoon: [] } as T;
  }
  if (route === "multichain/portfolio") {
    const by = new Map<string, Holding[]>();
    for (const h of s.holdings) by.set(h.projectId, [...(by.get(h.projectId) ?? []), h]);
    return { wallet: w.evm, tronWallet: w.tron, items: [...by.values()].map(hs => ({ projectId: hs[0].projectId, title: hs[0].title, totalShares: hs.reduce((t, h) => t + BigInt(h.shares), 0n).toString(), chains: hs.map(h => ({ chainId: h.chainId, network: net(h.chainId).network, contract: "demo", shares: h.shares, claimableAtomic: h.claimable, claimedAtomic: h.claimed, usdtDecimals: net(h.chainId).usdtDecimals })) })) } as T;
  }
  if (route === "multichain/activity") {
    const type = q.get("type"), network = q.get("network") ?? q.get("chain");
    const items = s.activity.filter(a => (!type || a.type === type) && (!network || a.network === network || String(a.chainId) === network));
    return { wallet: w.evm, items, nextCursor: null, comingSoon: [] } as T;
  }
  if (route === "multichain/transactions" && method === "POST") {
    const c = body as { type: string; projectId: string; chainId: number; asset?: string; amountAtomic?: string };
    if (c.type === "BUY") {
      const n = net(c.chainId), bal = s.balances[c.chainId], field = c.asset === "NATIVE" ? "native" : "usdt";
      if (BigInt(bal[field]) < BigInt(c.amountAtomic ?? "0")) throw new DemoError(`Not enough ${c.asset === "NATIVE" ? n.native : "USDT"} on ${n.name}. Add money first.`);
    }
    const t: Tx = { id: rid(), status: "AWAITING_APPROVAL", command: c, chainId: c.chainId, createdAt: new Date().toISOString(), title: c.type === "BUY" ? await projectTitle(c.projectId) : undefined };
    s.txs.unshift(t); s.txs = s.txs.slice(0, 50); save(s);
    return txView(t) as T;
  }
  const txMatch = route.match(/^multichain\/transactions\/([^/]+)(\/submit)?$/);
  if (txMatch) { const t = s.txs.find(x => x.id === txMatch[1]); if (!t) throw new DemoError("This item is no longer available.", 404); return txView(t) as T; }
  if (route === "notifications") return { items: s.notes, nextCursor: null } as T;
  if (route === "notifications/read-all") { s.notes.forEach(n => { n.readAt ??= new Date().toISOString(); }); save(s); return undefined as T; }
  const noteMatch = route.match(/^notifications\/([^/]+)\/read$/);
  if (noteMatch) { const n = s.notes.find(x => x.id === noteMatch[1]); if (n) n.readAt = new Date().toISOString(); save(s); return undefined as T; }
  if (route === "notification-preferences") return { userId: uid, transactionUpdates: true, supportUpdates: true, ...body } as T;
  if (route === "email-notifications") return { deliveryEnabled: false, verifiedEmail: me.email ?? null, verifiedAt: null, pendingEmail: null, pendingSource: null, verificationExpiresAt: null, transactionEmails: true, supportEmails: true, ...body } as T;
  if (route === "referral") return { referralCode: null, referralLink: null, eligible: false, direct: [], tier2: [] } as T;
  if (route.startsWith("referral/commissions")) return { items: [], nextCursor: null } as T;
  if (route.endsWith("/attachments")) { if (method === "GET") return [] as T; throw new DemoError("Attachments could not be uploaded right now. Try again later."); }
  if (route === "support" && method === "GET") return { items: s.tickets.map(({ messages, ...t }) => ({ ...t, userId: uid, messages: messages.slice(-1) })), nextCursor: null } as T;
  if (route === "support" && method === "POST") {
    const now = new Date().toISOString(), id = rid();
    const t: Ticket = { id, subject: String(body.subject ?? "Support"), status: "OPEN", createdAt: now, updatedAt: now, messages: [{ id: rid(), ticketId: id, authorId: uid, body: String(body.body ?? ""), createdAt: now }, { id: rid(), ticketId: id, authorId: "support", body: "Thanks for reaching out. Our support team will reply here shortly.", createdAt: now, author: { id: "support", name: "Exclusive Seed support" } }] };
    s.tickets.unshift(t); save(s); return { ...t, userId: uid } as T;
  }
  const ticketMatch = route.match(/^support\/([^/]+)(\/messages)?$/);
  if (ticketMatch) {
    const t = s.tickets.find(x => x.id === ticketMatch[1]); if (!t) throw new DemoError("This item is no longer available.", 404);
    if (ticketMatch[2] && method === "POST") { const m = { id: rid(), ticketId: t.id, authorId: uid, body: String(body.body ?? ""), createdAt: new Date().toISOString() }; t.messages.push(m); t.updatedAt = m.createdAt; save(s); return m as T; }
    return { ...t, userId: uid, nextMessageCursor: null } as T;
  }
  throw new DemoError("This is not available right now.", 404);
}
