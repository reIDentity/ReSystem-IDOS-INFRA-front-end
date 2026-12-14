import { InvestorSignIn } from "@/components/invest/SignIn";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getInvestorUser } from "@/lib/auth/session";
import { safeInvestorPath } from "@/lib/auth/security";
import { approvalOrigin, platformEnabled } from "@/lib/platform/server";
import { appDownloads } from "@/lib/reid/signup";
import { DEMO_MODE } from "@/lib/demo";

export const instant = false;

async function SignIn({ searchParams }: { searchParams: Promise<{ reidError?: string; next?: string; create?: string }> }) {
  const [user, params] = await Promise.all([getInvestorUser(), searchParams]);
  if (user && !params.reidError) redirect(safeInvestorPath(params.next));
  // Demo mode: sign-in happens on the entry screen (simulated reID).
  if (DEMO_MODE) redirect(`/access?next=${encodeURIComponent(safeInvestorPath(params.next))}`);
  return <InvestorSignIn error={params.reidError} next={safeInvestorPath(params.next)} mobileConnect={platformEnabled()} linkOrigin={approvalOrigin()} downloads={appDownloads()} create={params.create === "1"} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ reidError?: string; next?: string; create?: string }> }) {
  return <Suspense fallback={<div className="investor-app iv-auth-loading" role="status">Loading reID sign-in…</div>}><SignIn searchParams={searchParams} /></Suspense>;
}
