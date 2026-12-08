import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, accessPassword, accessToken, passwordMatches, safeNext, WELCOME_COOKIE } from "@/lib/site-access";

const attempts = new Map<string, { count: number; until: number }>();

/** Unlock the invite-only site with the shared password. */
export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now(), seen = attempts.get(ip);
  if (seen && seen.until > now && seen.count >= 8) return NextResponse.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => ({})) as { password?: unknown; next?: unknown };
  if (!accessPassword()) return NextResponse.json({ ok: true, next: safeNext(body.next) });
  if (!(await passwordMatches(body.password))) {
    attempts.set(ip, { count: (seen && seen.until > now ? seen.count : 0) + 1, until: now + 10 * 60 * 1000 });
    return NextResponse.json({ error: "That password isn’t right. Please try again." }, { status: 401 });
  }
  attempts.delete(ip);
  const response = NextResponse.json({ ok: true, next: safeNext(body.next) });
  response.cookies.set(ACCESS_COOKIE, await accessToken(accessPassword()), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: ACCESS_MAX_AGE,
  });
  response.cookies.set(WELCOME_COOKIE, "1", { httpOnly: false, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
