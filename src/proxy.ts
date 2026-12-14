import { NextRequest, NextResponse } from "next/server";
import { openSession, safeInvestorPath, SESSION_COOKIE } from "@/lib/auth/security";
import { referralCookie, referralFromUrl } from "@/lib/referral-link";
import { isOpenPath, REID_SESSION_COOKIES, safeNext } from "@/lib/site-access";

// A `?ref=CODE` link on any page stores the code for checkout (last link wins).
function withReferral(request: NextRequest, response: NextResponse) {
  const code = referralFromUrl(request.nextUrl);
  if (code) response.cookies.set(referralCookie(code, process.env.NODE_ENV === "production"));
  return response;
}

async function investorGate(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/invest/")) return NextResponse.next();
  // Live sessions belong to the backend. The authenticated server layout checks
  // them on every render; a legacy frontend cookie cannot authorize live access.
  if (process.env.PLATFORM_API_BASE) return NextResponse.next();
  const user = await openSession(request.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET);
  if (user) return NextResponse.next();
  const url = new URL("/invest", request.url);
  url.searchParams.set("next", safeInvestorPath(`${request.nextUrl.pathname}${request.nextUrl.search}`));
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

// Invite-only gate (on when SITE_ACCESS_PASSWORD is set): pages need the access cookie,
// except the gate itself and reID sign-in / create under /invest.
// Step 1 of the site: a reID sign-in is the only way in (no password). Without one, every page
// goes to /access (Login with reID / Create reID). Signed-in visitors start in their dashboard.
async function siteGate(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const reid = REID_SESSION_COOKIES.some(name => !!request.cookies.get(name)?.value);
  const go = (to: string) => { const response = NextResponse.redirect(new URL(to, request.url)); response.headers.set("Cache-Control", "no-store"); return response; };
  if (pathname === "/access") return reid ? go(safeNext(request.nextUrl.searchParams.get("next")) === "/" ? "/invest/home" : safeNext(request.nextUrl.searchParams.get("next"))) : null;
  if (pathname === "/") return go(reid ? "/invest/home" : "/access");
  // Signed-in investors see projects inside their dashboard, not the public page.
  if (reid && /^\/projects\/[A-Za-z0-9_-]+$/.test(pathname)) return go(`/invest/products/${pathname.slice("/projects/".length)}`);
  if (isOpenPath(pathname) || reid) return null;
  return go(`/access?next=${encodeURIComponent(`${pathname}${search}`)}`);
}

export async function proxy(request: NextRequest) {
  return withReferral(request, (await siteGate(request)) ?? await investorGate(request));
}

// The investor gate covers /invest/*. Other pages run the proxy when a `ref` query is present,
// and the invite-only gate covers every page (public files with a dot, APIs and assets skip it).
export const config = {
  matcher: [
    "/invest/:path*",
    { source: "/((?!invest/|api/|_next/|images/|fonts/|favicon.ico).*)", has: [{ type: "query", key: "ref" }] },
    "/((?!invest/|api/|_next/|images/|fonts/|favicon.ico|.*\\..*).*)",
  ],
};
