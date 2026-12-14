import { connection } from "next/server";
import { fetchPrices } from "@/lib/wallet-chain";

export async function GET() {
  await connection();
  try {
    return Response.json(await fetchPrices(), { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120" } });
  } catch {
    return Response.json({ error: "Live prices are unavailable right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
