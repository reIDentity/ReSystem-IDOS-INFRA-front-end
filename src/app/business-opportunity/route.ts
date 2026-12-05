import { businessOpportunityTarget } from "@/lib/referral-link";

// Shared business-opportunity links open the landing catalogue. A valid
// `?ref=` code is kept so the proxy stores it (last link wins).
export async function GET(request: Request) {
  return new Response(null, { status: 307, headers: { Location: new URL(businessOpportunityTarget(request.url), request.url).toString(), "Cache-Control": "no-store" } });
}
