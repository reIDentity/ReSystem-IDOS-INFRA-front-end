import { connection } from "next/server";
import { readToken, TOKEN_NETWORKS, type TokenNetwork } from "@/lib/wallet-chain";

export async function GET(request: Request) {
  await connection();
  const q = new URL(request.url).searchParams;
  const network = q.get("network") ?? "", contract = (q.get("contract") ?? "").trim(), owner = (q.get("owner") ?? "").trim();
  if (!(network in TOKEN_NETWORKS)) return Response.json({ error: "Unsupported network." }, { status: 400 });
  try {
    return Response.json(await readToken(network as TokenNetwork, contract, owner), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Token could not be read." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
