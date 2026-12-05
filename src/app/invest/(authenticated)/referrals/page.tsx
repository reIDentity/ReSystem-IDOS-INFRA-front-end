import { notFound } from "next/navigation";
import { connection } from "next/server";
import { InvestorReferrals } from "@/components/invest/Referrals";
import { investmentPortalEnabled } from "@/lib/platform/features";

export default async function Page() {
  // Read the release flag at request time, never from a build-time prerender.
  await connection();
  if (!investmentPortalEnabled()) notFound();
  return <InvestorReferrals />;
}

// Validate the backend session at request time on every protected navigation.
export const instant = false;
