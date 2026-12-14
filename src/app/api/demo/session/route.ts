import { NextResponse } from "next/server";
import { DEMO_COOKIE, DEMO_MODE, encodeDemoIdentity } from "@/lib/demo";

// Demo-only sign-in: sets a readable cookie with the chosen display name. Refused outside demo mode.
export async function POST(request: Request) {
  if (!DEMO_MODE) return NextResponse.json({ error: "Not available" }, { status: 404 });
  let body: { name?: unknown; email?: unknown } = {};
  try { body = await request.json(); } catch { /* empty body */ }
  const name = typeof body.name === "string" ? body.name.trim().replace(/[^\p{L}\p{N} ._@-]/gu, "").slice(0, 60) : "";
  if (name.length < 2) return NextResponse.json({ error: "Enter your reID name." }, { status: 400 });
  const email = typeof body.email === "string" ? body.email.trim().slice(0, 120) : undefined;
  const response = NextResponse.json({ ok: true });
  response.cookies.set(DEMO_COOKIE, encodeDemoIdentity({ name, email }), { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 7 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(DEMO_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
