import { DEMO_MODE } from "../demo";
import { snapshotFor } from "./demo-snapshot";
import { publishedLandingProject, landingProjectStats } from "./landing-project";
import type { Project, ProjectState } from "./types";
import type { SalePhasesResponse } from "./api.generated";
import { products } from "@/data/products";

/** Branded aliases stay bound to their original record, never a same-name replacement. */
export const publicProjectAliasId = (slug: string) => products.find(p => p.id === slug.toLowerCase())?.projectId;
/** A successor requires a missing or verified archived original and an explicit replacement relation. */
export const publicProjectReplacementId = (originalId: string) => products.find(p => p.projectId === originalId)?.replacementProjectId;
export function publicProjectPath(id: string, title: string, suffixLength: 12 | 32 = 12) {
  const alias = products.find(p => p.projectId === id);
  if (alias) return `/projects/${alias.id}`;
  const name = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "") || "project";
  return `/projects/${name}-${id.replaceAll("-", "").slice(0, suffixLength).toLowerCase()}`;
}
export function projectIdFromSlug(slug: string, catalogue: readonly Pick<Project, "id">[]) {
  const suffix = /-([0-9a-f]{32}|[0-9a-f]{12})$/.exec(slug.toLowerCase())?.[1];
  if (!suffix) return null;
  const matches = catalogue.filter(p => p.id.replaceAll("-", "").startsWith(suffix));
  return matches.length === 1 ? matches[0].id : null;
}
export function catalogueProjectPath(project: Pick<Project, "id" | "title">, catalogue: readonly Pick<Project, "id">[]) {
  const prefix = project.id.replaceAll("-", "").slice(0, 12);
  const collision = catalogue.some(p => p.id !== project.id && p.id.replaceAll("-", "").startsWith(prefix));
  return publicProjectPath(project.id, project.title, collision ? 32 : 12);
}
export const projectContributionPath = (id: string) => `/invest?next=${encodeURIComponent(`/invest/products/${id}#invest`)}`;
export const validProjectId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export class PublicProjectError extends Error {
  constructor(public status: number) {
    super(status === 404 ? "This project is not published or is no longer available." : "Project information is temporarily unavailable. Please try again.");
  }
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const uint = (v: unknown): v is string => typeof v === "string" && /^(0|[1-9][0-9]{0,77})$/.test(v) && BigInt(v) < 2n ** 256n;
export function validPublicResponse(section: string, data: unknown) {
  if (!record(data)) return false;
  if (section === "details") return data.media === undefined || (Array.isArray(data.media) && data.media.every(m => record(m) && typeof m.cid === "string" && typeof m.filename === "string" && typeof m.mimeType === "string"));
  if (section === "chain") return uint(data.totalSupply) && uint(data.remainingSupply) && uint(data.maxFractions) && typeof data.saleOpen === "boolean" && typeof data.purchasePaused === "boolean";
  if (section === "revenue") return Array.isArray(data.assets) && data.assets.every(a => record(a) && ["REAED", "USDT"].includes(String(a.asset)) && a.decimals === (a.asset === "REAED" ? 18 : 6) && [a.fundedAtomic, a.claimedTotalAtomic, a.reserveAtomic].every(uint))
    && record(data.history) && ["available", "unavailable"].includes(String(data.history.status)) && (data.history.items === null || (Array.isArray(data.history.items) && data.history.items.every(h => record(h) && typeof h.tx_hash === "string" && /^0x[0-9a-f]{64}$/i.test(h.tx_hash) && record(h.args_json))));
  if (section === "supply") return typeof data.projectId === "string" && [data.maxFractions, data.reservedBlocks, data.sold, data.available].every(uint)
    && Array.isArray(data.chains) && data.chains.every(c => record(c) && Number.isSafeInteger(c.chainId) && typeof c.name === "string" && typeof c.status === "string" && (c.contract === null || typeof c.contract === "string") && (c.explorerUrl === null || typeof c.explorerUrl === "string"))
    && Array.isArray(data.phases) && data.phases.every(p => record(p) && Number.isSafeInteger(p.number) && typeof p.name === "string" && typeof p.status === "string" && typeof p.whitelist === "boolean" && [p.blocks, p.sold, p.available].every(uint) && (p.priceUsdtMicros === null || uint(p.priceUsdtMicros)));
  if (section === "multichain-revenue") {
    const totals = data.totals;
    return typeof data.projectId === "string" && typeof data.fresh === "boolean" && typeof data.complete === "boolean" && typeof data.readAt === "string" && Number.isFinite(Date.parse(data.readAt))
      && record(totals) && [totals.fundedUsdtMicros, totals.claimedUsdtMicros, totals.unclaimedUsdtMicros, totals.last30DaysUsdtMicros, totals.todayUsdtMicros, totals.monthUsdtMicros].every(uint)
      && Array.isArray(data.days) && data.days.length === 30 && data.days.every(d => record(d) && typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && uint(d.usdtMicros))
      && Array.isArray(data.payments) && data.payments.length <= 100 && data.payments.every(p => record(p) && Number.isSafeInteger(p.chainId) && typeof p.name === "string" && typeof p.txHash === "string" && /^0x[0-9a-f]{64}$/i.test(p.txHash) && typeof p.explorerUrl === "string" && /^https:\/\//.test(p.explorerUrl) && uint(p.block) && uint(p.usdtMicros) && (p.at === null || (typeof p.at === "string" && Number.isFinite(Date.parse(p.at)))))
      && typeof data.paymentsTruncated === "boolean";
  }
  if (section === "chains") return Array.isArray(data.chains) && data.chains.every(c => record(c) && Number.isSafeInteger(c.chainId) && typeof c.name === "string" && typeof c.nativeSymbol === "string");
  if (["legacy", "excluded"].includes(String(data.mode))) return true;
  const phase = (p: unknown) => record(p) && typeof p.id === "string" && typeof p.name === "string" && [p.blocks, p.sold, p.remaining, p.unitPriceAtomic].every(uint) && typeof p.open === "boolean" && typeof p.whitelist === "boolean";
  return data.mode === "phased" && [data.totalBlocks, data.reservedBlocks, data.unallocatedBlocks, data.whitelistBlocks, data.publicBlocks].every(uint)
    && (data.current === null || phase(data.current)) && Array.isArray(data.phases) && data.phases.every(phase);
}

/** Anonymous reads only. Never forward a session or accept an arbitrary API path. */
export async function readPublicProject<T>(id: string, section: "details" | "chain" | "revenue" | "phases" | "supply" = "details", page = 1): Promise<T> {
  if (!validProjectId(id) || !["details", "chain", "revenue", "phases", "supply"].includes(section) || !Number.isSafeInteger(page) || page < 1 || page > 100000) throw new PublicProjectError(404);
  const suffix = section === "details" ? "" : `/${section}${section === "phases" ? `?page=${page}` : ""}`;
  return readPublic<T>(`projects/${id}${suffix}`, section, data => section !== "details" || publishedLandingProject(id, data) !== null);
}

export function readPublicChains<T>(): Promise<T> {
  return readPublic<T>("chains", "chains", () => true);
}

async function readPublic<T>(path: string, section: string, exists: (data: unknown) => boolean): Promise<T> {
  try { return await readPublicLive<T>(path, section, exists); }
  catch (problem) { if (DEMO_MODE) { const snap = snapshotFor(path); if (snap) return snap as T; } throw problem; }
}
async function readPublicLive<T>(path: string, section: string, exists: (data: unknown) => boolean): Promise<T> {
  try {
    const response = await fetch(`/api/platform/${path}`, { method: "GET", credentials: "omit", cache: "no-store", redirect: "error", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) { await response.body?.cancel(); throw new PublicProjectError(response.status); }
    const reader = response.body?.getReader();
    if (!reader) throw new PublicProjectError(502);
    const parts: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const next = await reader.read(); if (next.done) break;
        size += next.value.byteLength;
        if (size > 2 * 1024 * 1024) throw new PublicProjectError(502);
        parts.push(next.value);
      }
    } finally { await reader.cancel(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!exists(data)) throw new PublicProjectError(404);
    if (!validPublicResponse(section, data)) throw new PublicProjectError(502);
    return data as T;
  } catch (error) { throw error instanceof PublicProjectError ? error : new PublicProjectError(502); }
}

/** Use a public phase's capacity, never infer a guest's whitelist status or balance. */
export function publicSale(project: Project | undefined, chain: ProjectState | undefined, phases?: SalePhasesResponse) {
  const verified = project && chain && landingProjectStats(project, chain, null).sold !== "—";
  const supply = verified ? chain : undefined;
  const view = phases?.mode === "phased" && phases.totalBlocks === supply?.maxFractions ? phases : undefined;
  const current = view?.current;
  const integer = (v: unknown): v is string => typeof v === "string" && /^[0-9]+$/.test(v);
  const limit = !supply ? null : !supply.saleOpen || supply.purchasePaused ? 0n
    : !project?.businessOpportunity ? BigInt(supply.remainingSupply)
    : !view ? null : !current?.open ? 0n
    : integer(current.remaining) && BigInt(current.remaining) <= BigInt(supply.remainingSupply) ? BigInt(current.remaining) : null;
  const usdtPrice = project?.businessOpportunity ? current?.open && integer(current.unitPriceAtomic) ? current.unitPriceAtomic : undefined : project?.unitPriceUsdtAtomic;
  const nativePrice = project?.businessOpportunity ? usdtPrice ? String(BigInt(usdtPrice) * 3600000000000n) : undefined : project?.unitPriceReaedAtomic;
  return { supply, view, limit, usdtPrice, nativePrice };
}
