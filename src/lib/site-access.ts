/**
 * Invite-only password gate for the public site. Off unless SITE_ACCESS_PASSWORD is set.
 * The cookie holds an HMAC of the password, so changing the password signs everyone out.
 * Runs in both the proxy and route handlers (Web Crypto only).
 */
export const ACCESS_COOKIE = "re_site_access";
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 30;
/** Cookies that mean the visitor signed in with reID (backend session or legacy investor session). */
export const REID_SESSION_COOKIES = ["resystem_session", "resystem_investor_session", "resystem_demo_session"];
/** Set after a password unlock so the site can invite the visitor to sign up for reID. */
export const WELCOME_COOKIE = "re_welcome";

export function accessPassword(env: Record<string, string | undefined> = process.env): string {
  return (env.SITE_ACCESS_PASSWORD || "").trim();
}

export async function accessToken(password: string, secret = process.env.SESSION_SECRET || ""): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(`${secret}:${password}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("re-site-access-v1")));
  return Array.from(sig, b => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hasSiteAccess(cookie: string | undefined): Promise<boolean> {
  const password = accessPassword();
  if (!password) return true;
  return !!cookie && sameText(cookie, await accessToken(password));
}

export async function passwordMatches(input: unknown): Promise<boolean> {
  const password = accessPassword();
  if (!password || typeof input !== "string" || input.length > 200) return false;
  return sameText(await accessToken(input.trim()), await accessToken(password));
}

/** Where to go after unlocking: same-site paths only. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") && !value.startsWith("/access") ? value : "/";
}

/** Pages that stay open: the gate itself and reID sign-in / create (and the investor app behind it). */
export function isOpenPath(pathname: string): boolean {
  return pathname === "/access" || pathname === "/invest" || pathname.startsWith("/invest/") || pathname.startsWith("/api/");
}
