/**
 * Investment Portal display rules shared by checkout, holdings and referrals.
 * Purchase checks mirror backend src/portal.ts so the screen never offers a
 * quantity the backend refuses; the backend stays the authority.
 */
import { units } from "./money.ts";

const whole = (value: string | null | undefined): value is string => typeof value === "string" && /^[0-9]+$/.test(value);

/** Token units per whole block: 1 for V4 projects, 100 for V5. Absent or invalid means 1. */
export function unitsPerBlockOf(source: unknown): number {
  const value = source && typeof source === "object" ? (source as { unitsPerBlock?: unknown }).unitsPerBlock : undefined;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 1 && /^10*$/.test(String(value)) ? value : 1;
}

/** Shares held, from token units. ("120", 100) → "1.2"; ("1200") → "1,200". */
export function formatShares(quantity: string, unitsPerBlock = 1): string {
  const places = unitsPerBlock > 1 && /^10*$/.test(String(unitsPerBlock)) ? String(unitsPerBlock).length - 1 : 0;
  return units(quantity, places);
}

/** Total shares across holdings that may use different units per block. */
export function totalShares(items: readonly ({ totalShares: string } & Record<string, unknown>)[]): string {
  const scale = items.reduce((max, item) => Math.max(max, unitsPerBlockOf(item)), 1);
  const sum = items.reduce((total, item) => total + (whole(item.totalShares) ? BigInt(item.totalShares) * BigInt(scale / unitsPerBlockOf(item)) : 0n), 0n);
  return formatShares(sum.toString(), scale);
}

/** Business minimums per project (8 Dec 2026): IDOS 4 blocks, INFRA Global 10 blocks. The higher of this and the platform value applies. */
const MINIMUM_BLOCKS_FLOOR: Record<string, number> = {
  "d940abd9-257c-4776-9bd3-38cf07208476": 4,
  "ec716296-1b87-4df7-aa87-8e645ceffbee": 10,
};

/** A project's minimum order in blocks (default 1). */
export function minimumBlocks(project: { id?: string | null; minBlocks?: number | null } | null | undefined): number {
  const value = project?.minBlocks;
  const platform = typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 1;
  const floor = project?.id ? MINIMUM_BLOCKS_FLOOR[project.id.toLowerCase()] ?? 1 : 1;
  return Math.max(platform, floor);
}

/** The smallest quantity the buyer may choose: the minimum, or exactly the rest when fewer remain. */
export function lowestQuantity(minBlocks: number, remaining: bigint | null): bigint {
  const min = BigInt(minBlocks);
  return remaining !== null && remaining > 0n && remaining < min ? remaining : min;
}

/** Same rule as the backend's minimumViolation: at least the minimum, or exactly the remaining blocks. */
export function meetsMinimum(quantity: bigint, minBlocks: number, remaining: bigint | null): boolean {
  const min = BigInt(minBlocks);
  if (quantity >= min) return true;
  return remaining !== null && remaining < min && quantity === remaining;
}

export const KYC_NOTICE = "Complete identity verification in reID before buying.";
export const HNI_NOTICE = "This sale tier is open to approved HNI investors only.";
export const COMING_SOON_NOTICE = "This project is coming soon. Purchases open when it launches.";
export const COMING_SOON_LABEL = "Coming soon";

/**
 * The backend's listing state. Only an explicit `COMING_SOON` closes a project to
 * buying; `LIVE` or an absent field (older backends) keeps today's screens.
 * This is not gated by the Investment Portal flag.
 */
export function isComingSoon(project: { listingStatus?: string | null } | null | undefined): boolean {
  return project?.listingStatus === "COMING_SOON";
}

/** Live projects before Coming soon ones, otherwise keeping the given order. */
export function liveFirst<T>(items: readonly T[], project: (item: T) => { listingStatus?: string | null } | null | undefined): T[] {
  return [...items.filter(item => !isComingSoon(project(item))), ...items.filter(item => isComingSoon(project(item)))];
}

export type PurchaseNotice = "coming_soon" | "kyc" | "hni" | null;

/**
 * Which eligibility notice the checkout shows, in the backend's refusal order.
 * With the Investment Portal flag off (`portal` false) each notice needs the
 * backend field that drives it: KYC only when the session says `kycRequired`,
 * so an older backend (kycStatus always "not_requested") keeps today's text.
 * A session that says `kycRequired: false` or `isHni: true` never sees that notice.
 */
export function purchaseNotice(input: { listingStatus?: string | null; kycStatus?: string | null; requiresHni?: boolean | null; kycRequired?: unknown; isHni?: unknown }, portal = true): PurchaseNotice {
  if (isComingSoon(input)) return "coming_soon";
  const kycApplies = portal ? input.kycRequired !== false : input.kycRequired === true;
  if (kycApplies && input.kycStatus !== "approved") return "kyc";
  if (input.requiresHni === true && input.isHni !== true) return "hni";
  return null;
}

/** USDT micros as a plain amount, e.g. "30000000" → "30". */
export function usdt(micros: string | null | undefined): string {
  return whole(micros) ? `${units(micros, 6)} USDT` : "—";
}
