import { NextRequest, NextResponse } from "next/server";
import { openSession, safeInvestorPath, SESSION_COOKIE } from "@/lib/auth/security";
import { referralCookie, referralFromUrl } from "@/lib/referral-link";
import { ACCESS_COOKIE, hasSiteAccess, isOpenPath, REID_SESSION_COOKIES } from "@/lib/site-access";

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
async function siteGate(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Someone signed in with reID never needs the invite password.
  const reid = REID_SESSION_COOKIES.some(name => !!request.cookies.get(name)?.value);
  if (pathname === "/access" && reid) return NextResponse.redirect(new URL(request.nextUrl.searchParams.get("next")?.startsWith("/") ? request.nextUrl.searchParams.get("next")! : "/", request.url));
  if (isOpenPath(pathname) || reid || await hasSiteAccess(request.cookies.get(ACCESS_COOKIE)?.value)) return null;
  const url = new URL("/access", request.url);
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  return response;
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
