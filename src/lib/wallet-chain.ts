// Public price feed and token reads for the investor wallet (server side only).
// Prices: CoinGecko simple price, with Binance public market data as a fallback. Token reads: public testnet RPCs.

export type PriceTable = { BNB: number; ETH: number; TRX: number; USDT: number; source: string; updatedAt: string };

const COINGECKO = "https://api.coingecko.com/api/v3/simple/price?ids=binancecoin,ethereum,tron,tether&vs_currencies=usd";
const BINANCE = 'https://data-api.binance.vision/api/v3/ticker/price?symbols=["BNBUSDT","ETHUSDT","TRXUSDT"]';
const positive = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

export async function fetchPrices(fetcher: typeof fetch = fetch): Promise<PriceTable> {
  const updatedAt = new Date().toISOString();
  try {
    const r = await fetcher(COINGECKO, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json() as Record<string, { usd?: number }>;
      const BNB = positive(j.binancecoin?.usd), ETH = positive(j.ethereum?.usd), TRX = positive(j.tron?.usd);
      if (BNB && ETH && TRX) return { BNB, ETH, TRX, USDT: positive(j.tether?.usd) ?? 1, source: "CoinGecko", updatedAt };
    }
  } catch { /* fall through to Binance */ }
  const r = await fetcher(BINANCE, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error("Price feed unavailable");
  const rows = await r.json() as { symbol: string; price: string }[];
  const get = (s: string) => positive(Number(rows.find(x => x.symbol === s)?.price));
  const BNB = get("BNBUSDT"), ETH = get("ETHUSDT"), TRX = get("TRXUSDT");
  if (!BNB || !ETH || !TRX) throw new Error("Price feed unavailable");
  return { BNB, ETH, TRX, USDT: 1, source: "Binance", updatedAt };
}

export const TOKEN_NETWORKS = {
  "bsc-testnet": { kind: "evm", rpc: "https://bsc-testnet-rpc.publicnode.com" },
  sepolia: { kind: "evm", rpc: "https://ethereum-sepolia-rpc.publicnode.com" },
  "tron-nile": { kind: "tron", rpc: "https://nile.trongrid.io" },
} as const;
export type TokenNetwork = keyof typeof TOKEN_NETWORKS;
export type TokenInfo = { network: TokenNetwork; contract: string; symbol: string; name: string; decimals: number; balanceAtomic: string };

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function tronToHex(address: string): string {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) throw new Error("Enter a valid TRON address (starts with T).");
  let n = 0n; for (const c of address) n = n * 58n + BigInt(B58.indexOf(c));
  const hex = n.toString(16).padStart(50, "0"); // 21-byte address + 4-byte checksum
  if (!hex.startsWith("41")) throw new Error("Enter a valid TRON address (starts with T).");
  return hex.slice(2, 42);
}
const evmAddress = (a: string) => { if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error("Enter a valid contract address (0x… 42 characters)."); return a.toLowerCase(); };
const word = (hex: string) => hex.replace(/^0x/, "").padStart(64, "0");

function decodeString(hex: string): string {
  const h = hex.replace(/^0x/, "");
  if (!h) return "";
  if (h.length === 64) return Buffer.from(h, "hex").toString("utf8").replace(/\0+$/, ""); // bytes32 tokens
  const offset = parseInt(h.slice(0, 64), 16) * 2, length = parseInt(h.slice(offset, offset + 64), 16) * 2;
  return Buffer.from(h.slice(offset + 64, offset + 64 + length), "hex").toString("utf8");
}
const toInt = (hex: string) => (hex.replace(/^0x/, "") ? BigInt("0x" + hex.replace(/^0x/, "")).toString() : "0");

export async function readToken(network: TokenNetwork, contract: string, owner: string, fetcher: typeof fetch = fetch): Promise<TokenInfo> {
  const cfg = TOKEN_NETWORKS[network];
  if (!cfg) throw new Error("Unsupported network.");
  let call: (data: string) => Promise<string>;
  let ownerWord: string; let contractOut: string;
  if (cfg.kind === "evm") {
    const to = evmAddress(contract); contractOut = to; ownerWord = word(evmAddress(owner));
    call = async data => {
      const r = await fetcher(cfg.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }), signal: AbortSignal.timeout(8000) });
      const j = await r.json() as { result?: string; error?: unknown };
      if (!r.ok || j.error || typeof j.result !== "string") throw new Error("The network did not answer. Try again.");
      return j.result;
    };
  } else {
    tronToHex(contract); contractOut = contract; ownerWord = word(tronToHex(owner));
    call = async data => {
      const selectorMap: Record<string, string> = { "0x95d89b41": "symbol()", "0x06fdde03": "name()", "0x313ce567": "decimals()" };
      const fn = data.startsWith("0x70a08231") ? "balanceOf(address)" : selectorMap[data];
      const r = await fetcher(`${cfg.rpc}/wallet/triggerconstantcontract`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner_address: owner, contract_address: contract, function_selector: fn, parameter: fn === "balanceOf(address)" ? data.slice(10) : "", visible: true }), signal: AbortSignal.timeout(8000) });
      const j = await r.json() as { constant_result?: string[]; result?: { result?: boolean } };
      if (!r.ok || !j.constant_result?.[0]) throw new Error("The network did not answer. Try again.");
      return j.constant_result[0];
    };
  }
  const [sym, nm, dec, bal] = await Promise.all([call("0x95d89b41"), call("0x06fdde03").catch(() => ""), call("0x313ce567"), call("0x70a08231" + ownerWord)]);
  const symbol = decodeString(sym).trim(), decimals = Number(toInt(dec));
  if (!symbol || !Number.isInteger(decimals) || decimals > 36) throw new Error("This address is not a token contract on this network.");
  return { network, contract: contractOut, symbol: symbol.slice(0, 16), name: (decodeString(nm).trim() || symbol).slice(0, 48), decimals, balanceAtomic: toInt(bal) };
}
