import { registerReid, sendEmailCode, signupConfig, SignupError, validateSignup, validSessionToken, verifyEmail } from "@/lib/reid/signup";

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });

/** Same-site browser requests only: this route creates accounts and must not be driven cross-site. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(request.url).origin]);
  if (process.env.PLATFORM_APP_ORIGIN) { try { allowed.add(new URL(process.env.PLATFORM_APP_ORIGIN).origin); } catch { /* ignore */ } }
  return allowed.has(origin);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Request origin rejected." }, 403);
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return reply({ error: "JSON body required." }, 415);
  const text = await request.text();
  if (text.length > 4096) return reply({ error: "Request too large." }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return reply({ error: "Invalid request." }, 400); }
  let config;
  try { config = signupConfig(); } catch { return reply({ error: "Creating a reID here isn’t available yet." }, 503); }
  try {
    if (body.action === "register") {
      const { value, errors } = validateSignup(body);
      if (!value) return reply({ error: "Check the highlighted fields.", fields: errors }, 400);
      const account = await registerReid(value, config);
      return reply({ token: account.token, email: account.email, codeSent: account.codeSent });
    }
    if (!validSessionToken(body.token)) return reply({ error: "Your sign-up session expired. Please start again." }, 401);
    if (body.action === "resend") { await sendEmailCode(body.token, config); return reply({ ok: true }); }
    if (body.action === "verify") { await verifyEmail(body.token, String(body.code ?? ""), config); return reply({ ok: true }); }
    return reply({ error: "Unknown action." }, 400);
  } catch (error) {
    if (error instanceof SignupError) return reply({ error: error.message, ...(error.field ? { fields: { [error.field]: error.message } } : {}) }, error.status);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
}
