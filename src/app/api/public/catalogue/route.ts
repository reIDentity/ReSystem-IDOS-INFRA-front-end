import { getLandingPublicSnapshot } from "@/lib/platform/landing-server";
import { connection } from "next/server";
import { DEMO_MODE } from "@/lib/demo";
import { snapshotCatalogue } from "@/lib/platform/demo-snapshot";

export async function GET() {
  await connection();
  try {
    return Response.json(await getLandingPublicSnapshot(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=15" } });
  } catch {
    if (DEMO_MODE) return Response.json(snapshotCatalogue(), { headers: { "Cache-Control": "no-store" } });
    return Response.json({ error: "Published catalogue is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
