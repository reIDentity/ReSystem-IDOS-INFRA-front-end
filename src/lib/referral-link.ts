/**
 * Referral link capture (decision D18: last link wins for 30 days). Pure and
 * framework-free so the proxy, route handler and checkout share one rule.
 */
export const REF_COOKIE = "resystem_ref";
export const REF_MAX_AGE = 30 * 24 * 60 * 60;
/** Landing catalogue section the business-opportunity link opens. */
export const CATALOGUE_ANCHOR = "#where";

/** Mirrors the backend: 6-16 letters or digits, case-insensitive. */
export function parseReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{6,16}$/.test(code) ? code : null;
}

export type ReferralCookie = { name: string; value: string; maxAge: number; path: "/"; sameSite: "lax"; secure: boolean; httpOnly: false };

/** First-party cookie the checkout reads; Secure in production. */
export function referralCookie(code: string, secure: boolean): ReferralCookie {
  return { name: REF_COOKIE, value: code, maxAge: REF_MAX_AGE, path: "/", sameSite: "lax", secure, httpOnly: false };
}

/** The valid `?ref=` code of a request URL, or null. */
export function referralFromUrl(url: string | URL): string | null {
  try { return parseReferralCode(new URL(url).searchParams.get("ref")); } catch { return null; }
}

/** Where `/business-opportunity` sends a visitor, keeping a valid code. */
export function businessOpportunityTarget(url: string | URL): string {
  const code = referralFromUrl(url);
  return `/${code ? `?ref=${code}` : ""}${CATALOGUE_ANCHOR}`;
}

/** Reads the stored code from a `document.cookie` style header. */
export function readReferralCookie(header: string | null | undefined): string | null {
  for (const part of (header || "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === REF_COOKIE) {
      try { return parseReferralCode(decodeURIComponent(rest.join("="))); } catch { return null; }
    }
  }
  return null;
}
