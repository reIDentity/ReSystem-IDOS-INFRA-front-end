import { NextRequest, NextResponse } from "next/server";

/**
 * Request Access: emails the request to the team inbox (ACCESS_REQUEST_TO) and a confirmation
 * to the requester, through Resend (RESEND_API_KEY, ACCESS_REQUEST_FROM on a verified domain).
 * The team replies with the access code.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const recent = new Map<string, number>();

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, max) : "";
}

async function send(key: string, mail: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(mail), cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    return res.ok;
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const name = clean(body.name, 100), email = clean(body.email, 254).toLowerCase(), phone = clean(body.phone, 40), message = clean(body.message, 1000);
  const errors: Record<string, string> = {};
  if (!name) errors.name = "Enter your full name";
  if (!EMAIL.test(email)) errors.email = "Enter a valid email address";
  if (Object.keys(errors).length) return NextResponse.json({ errors }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const last = recent.get(`${ip}|${email}`) || 0;
  if (Date.now() - last < 60_000) return NextResponse.json({ error: "Request already sent. Please check your email." }, { status: 429 });

  const key = process.env.RESEND_API_KEY, to = process.env.ACCESS_REQUEST_TO || "adm.resystem@gmail.com", from = process.env.ACCESS_REQUEST_FROM || "reSYSTEM Access <onboarding@resend.dev>";
  if (!key) return NextResponse.json({ error: "Access requests are being set up. Please try again shortly." }, { status: 503 });

  const team = await send(key, {
    from, to: to.split(",").map(s => s.trim()).filter(Boolean), reply_to: email,
    subject: `Access request: ${name}`,
    text: `New access request for the Investment website.\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || "—"}\nMessage: ${message || "—"}\n\nReply to this email with the access code.`,
  });
  if (!team) return NextResponse.json({ error: "We couldn’t send your request. Please try again." }, { status: 502 });
  recent.set(`${ip}|${email}`, Date.now());
  await send(key, {
    from, to: [email], subject: "We received your access request",
    text: `Hi ${name},\n\nThanks for your interest. Our team will review your request and email your access code.\n\nreSYSTEM — Desert Tech Cloud Services LLC, Dubai`,
  });
  return NextResponse.json({ ok: true });
}
