import "server-only";
import { getPlatformSession, platformEnabled } from "@/lib/platform/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { openSession, SESSION_COOKIE } from "./security";

export const getInvestorUser = cache(async () => {
  // Session expiry and provider timeouts are request-time work, including when
  // Cache Components probes a route without a cookie during development.
  await connection();
  if (platformEnabled()) {
    const session = await getPlatformSession();
    if (!session?.user?.walletAddress) return null;
    return { id: session.user.id, name: investorDisplayName(session.user), wallet: session.user.walletAddress, kycStatus: session.user.kycStatus };
  }
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  return openSession(cookie, process.env.SESSION_SECRET);
});

/** A readable name: the reID name, else the reID username, never a raw account id or wallet. */
export function investorDisplayName(user: { id: string; name: string | null; username: string | null }): string {
  const machine = (value: string) => value === user.id || /^(0x)?[0-9a-f]{16,}$/i.test(value) || /^[0-9a-f-]{32,36}$/i.test(value);
  for (const candidate of [user.name, user.username]) {
    const value = candidate?.trim();
    if (value && !machine(value)) return value.slice(0, 120);
  }
  return "reID investor";
}
