/**
 * reID account sign-up through the reID user gateway, the same flow the reID mobile app uses:
 * a web app token (this site is allow-listed in the gateway's WEB_APP_IDS), register, then a
 * 6-digit email code. Pure module: only server routes call it, with an injectable fetch.
 */

export type SignupConfig = { gateway: string; appId: string; applicationSlug: string };
export type SignupInput = { username: string; email: string; password: string; acceptTerms: boolean };
export type SignupField = "username" | "email" | "password" | "acceptTerms";

export class SignupError extends Error {
  readonly status: number;
  readonly field?: SignupField;
  constructor(message: string, status = 400, field?: SignupField) { super(message); this.status = status; this.field = field; }
}

const DEFAULTS = { gateway: "https://uat-user-gateway.reidentity.net", appId: "investments-portal", applicationSlug: "reid-app" };
const TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function signupConfig(env: Record<string, string | undefined> = typeof process === "undefined" ? {} : process.env): SignupConfig {
  const gateway = new URL(env.REID_USERS_GATEWAY_URL || DEFAULTS.gateway);
  if (gateway.protocol !== "https:" || gateway.username || gateway.password || gateway.search || gateway.hash) throw new Error("Invalid reID gateway");
  const appId = env.REID_WEB_APP_ID || DEFAULTS.appId, applicationSlug = env.REID_APPLICATION_SLUG || DEFAULTS.applicationSlug;
  if (!/^[a-z0-9-]{1,64}$/.test(appId) || !/^[a-z0-9-]{1,64}$/.test(applicationSlug)) throw new Error("Invalid reID app settings");
  return { gateway: gateway.origin, appId, applicationSlug };
}

/** The reID app's own rules (reid-mobile src/schema/register.ts), so web and app accounts match. */
export function validateSignup(raw: unknown): { value?: SignupInput; errors: Partial<Record<SignupField, string>> } {
  const body = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password.trim() : "";
  const errors: Partial<Record<SignupField, string>> = {};
  if (!username) errors.username = "Choose a username";
  else if (username.length > 30) errors.username = "Keep it under 30 characters";
  else if (/\s/.test(username)) errors.username = "Usernames can’t contain spaces";
  else if (!/\d/.test(username)) errors.username = "Add at least one number";
  if (!EMAIL.test(email) || email.length > 254) errors.email = "Enter a valid email address";
  if (password.length < 8) errors.password = "Use at least 8 characters";
  else if (password.length > 100) errors.password = "Use 100 characters or fewer";
  else if (!/[A-Z]/.test(password)) errors.password = "Add an uppercase letter";
  else if (!/[0-9]/.test(password)) errors.password = "Add a number";
  if (body.acceptTerms !== true) errors.acceptTerms = "Agree to the Terms of Service and Privacy Policy";
  return Object.keys(errors).length ? { errors } : { value: { username, email, password, acceptTerms: true }, errors };
}

export function validSessionToken(value: unknown): value is string {
  return typeof value === "string" && value.length <= 4096 && TOKEN.test(value);
}

/** A short, printable gateway message (e.g. "Username already exists"), never raw internals. */
function gatewayMessage(body: unknown, fallback: string): string {
  const raw = body && typeof body === "object" ? (body as { message?: unknown }).message : undefined;
  const text = Array.isArray(raw) ? raw.find(item => typeof item === "string") : raw;
  if (typeof text !== "string") return fallback;
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return clean && clean.length <= 160 && !/error|exception|stack|mongo|axios|ECONN/i.test(clean) ? clean : fallback;
}

async function call(config: SignupConfig, fetcher: typeof fetch, path: string, init: { method: "GET" | "POST"; token?: string; body?: unknown }): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetcher(`${config.gateway}${path}`, {
      method: init.method,
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
  } catch { throw new SignupError("reID is unavailable right now. Please try again shortly.", 503); }
  const text = await response.text().catch(() => "");
  let body: unknown = null;
  if (text.length <= 64 * 1024) { try { body = JSON.parse(text); } catch { body = null; } }
  return { status: response.status, body };
}

async function appToken(config: SignupConfig, fetcher: typeof fetch): Promise<string> {
  const result = await call(config, fetcher, "/mobile/app_token", { method: "POST", body: { platform: "web", app_id: config.appId, install_id: crypto.randomUUID() } });
  const token = result.body && typeof result.body === "object" ? (result.body as { app_token?: unknown }).app_token : undefined;
  if (result.status !== 200 || !validSessionToken(token)) throw new SignupError("Creating a reID here isn’t available yet. Please use the reID mobile app.", 503);
  return token;
}

export async function sendEmailCode(token: string, config: SignupConfig, fetcher: typeof fetch = fetch): Promise<void> {
  const result = await call(config, fetcher, "/auth/email_code?category=email_verification", { method: "GET", token });
  if (result.status === 429) throw new SignupError("Please wait a moment before asking for another code.", 429);
  if (result.status < 200 || result.status >= 300) throw new SignupError(gatewayMessage(result.body, "We couldn’t send the code. Please try again."), result.status === 401 ? 401 : 502);
}

/** Creates the account, then emails the verification code. The session token stays with the user's browser only. */
export async function registerReid(input: SignupInput, config: SignupConfig, fetcher: typeof fetch = fetch): Promise<{ token: string; email: string; codeSent: boolean }> {
  const app = await appToken(config, fetcher);
  const result = await call(config, fetcher, "/public/auth/register", {
    method: "POST", token: app,
    body: { username: input.username, email: input.email, password: input.password, accept_terms: true, platform: "web", application_slug: config.applicationSlug },
  });
  const token = result.body && typeof result.body === "object" ? (result.body as { token?: unknown }).token : undefined;
  if (result.status === 429) throw new SignupError("Too many sign-up attempts. Please try again in a few minutes.", 429);
  if (result.status < 200 || result.status >= 300 || !validSessionToken(token)) {
    const message = gatewayMessage(result.body, "We couldn’t create your reID. Please check your details and try again.");
    const field: SignupField | undefined = /user ?name/i.test(message) ? "username" : /e-?mail/i.test(message) ? "email" : /password/i.test(message) ? "password" : undefined;
    throw new SignupError(message, result.status >= 500 ? 502 : 400, field);
  }
  let codeSent = true;
  try { await sendEmailCode(token, config, fetcher); } catch { codeSent = false; }
  return { token, email: input.email, codeSent };
}

export async function verifyEmail(token: string, code: string, config: SignupConfig, fetcher: typeof fetch = fetch): Promise<void> {
  if (!/^\d{6}$/.test(code)) throw new SignupError("Enter the 6-digit code from your email.", 400);
  const result = await call(config, fetcher, "/auth/verify_email", { method: "POST", token, body: { code } });
  if (result.status === 429) throw new SignupError("Too many attempts. Please wait a moment and try again.", 429);
  if (result.status < 200 || result.status >= 300) throw new SignupError(gatewayMessage(result.body, "That code didn’t work. Check it or send a new one."), result.status === 401 ? 401 : 400);
}

/** Public app download links; only https URLs are shown. */
export function appDownloads(env: Record<string, string | undefined> = typeof process === "undefined" ? {} : process.env): { ios: string | null; android: string | null } {
  const safe = (value?: string) => { try { const url = value ? new URL(value) : null; return url && url.protocol === "https:" && !url.username && !url.password ? url.href : null; } catch { return null; } };
  return { ios: safe(env.REID_IOS_APP_URL), android: safe(env.REID_ANDROID_APP_URL) };
}
