/**
 * DEMO_MODE fallback: a snapshot of the two published projects, used only when the platform
 * service does not answer, so sign-in, buying and the dashboard keep working.
 */
const CHAINS = [
  { chainId: 97, network: "bsc-testnet", name: "BNB Smart Chain Testnet", kind: "evm", nativeSymbol: "BNB", nativeDecimals: 18, usdt: { address: "0x0000000000000000000000000000000000000097", decimals: 18 }, factory: "", confirmations: 3, explorer: "https://testnet.bscscan.com", status: "live" },
  { chainId: 11155111, network: "sepolia", name: "Ethereum Sepolia", kind: "evm", nativeSymbol: "ETH", nativeDecimals: 18, usdt: { address: "0x0000000000000000000000000000000000011155", decimals: 6 }, factory: "", confirmations: 3, explorer: "https://sepolia.etherscan.io", status: "live" },
  { chainId: 3448148188, network: "tron-nile", name: "TRON Nile", kind: "tron", nativeSymbol: "TRX", nativeDecimals: 6, usdt: { address: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf", decimals: 6 }, factory: "", confirmations: 3, explorer: "https://nile.tronscan.org/#", status: "live" },
];
const DEF = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", category: "Identity", description: "Identity operating system for access, trust and connected services.", price: 25, max: 10000, sold: 8003, order: 1 },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", category: "Finance", description: "Multi-currency stablecoins pegged to USD, EUR, GBP and more.", price: 3000, max: 1000, sold: 800, order: 2 },
];
const at = "2026-12-01T00:00:00.000Z";

export function snapshotProject(id: string) {
  const d = DEF.find(p => p.id === id.toLowerCase());
  if (!d) return null;
  return { id: d.id, title: d.title, description: d.description, status: "PUBLISHED", version: 1, totalValueUsdtAtomic: String(d.price * d.max * 1e6), maxFractions: String(d.max), unitPriceUsdtAtomic: String(d.price * 1e6), unitPriceReaedAtomic: "0", category: d.category, displayOrder: d.order, deploymentMode: "MULTICHAIN", businessOpportunity: true, minBlocks: 1, currentPhase: "Seed", phaseRemaining: String(d.max - d.sold), phasePriceAtomic: String(d.price * 1e6), media: [], createdAt: at, updatedAt: at };
}
export function snapshotSupply(id: string) {
  const d = DEF.find(p => p.id === id.toLowerCase());
  if (!d) return null;
  const available = String(d.max - d.sold);
  return { projectId: d.id, maxFractions: String(d.max), reservedBlocks: String(d.max - 2000 > 0 && d.max > 2000 ? 8000 : 0), saleable: String(d.max), sold: String(d.sold), pendingReservations: "0", available, issuedOnChains: String(d.sold),
    chains: CHAINS.map(c => ({ chainId: c.chainId, network: c.network, name: c.name, status: "DEPLOYED", contract: c.usdt.address, explorerUrl: c.explorer, issued: null, chainCap: null, saleOpen: true })),
    phases: [{ number: 1, name: "Seed", status: "ACTIVE", whitelist: false, blocks: String(d.max - d.sold + 0), sold: "0", reserved: "0", available, priceUsdtMicros: String(d.price * 1e6), startsAt: null, endsAt: null, tier: "SEED", requiresHni: false }] };
}
export const snapshotChains = () => ({ chains: CHAINS, comingSoon: [] });
export const snapshotProjects = () => ({ items: DEF.map(d => snapshotProject(d.id)), nextCursor: null });
export const snapshotCatalogue = () => ({ items: DEF.map(d => ({ project: snapshotProject(d.id), chain: null, revenue: null })), fetchedAt: Date.now() });

/** Answer a platform GET path from the snapshot, or null when it has no answer. */
export function snapshotFor(path: string): unknown {
  const [route] = path.split("?");
  if (route === "chains") return snapshotChains();
  if (route === "projects") return snapshotProjects();
  const m = route.match(/^projects\/([^/]+)(?:\/(supply))?$/);
  if (m) return m[2] ? snapshotSupply(m[1]) : snapshotProject(m[1]);
  return null;
}
