import type { Metadata } from "next";
import { AccessGate } from "@/components/access/AccessGate";
import { safeNext } from "@/lib/site-access";
import { approvalOrigin, platformEnabled } from "@/lib/platform/server";
import { appDownloads } from "@/lib/reid/signup";

export const instant = false;

export const metadata: Metadata = { title: "Exclusive Invite Only", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AccessGate next={safeNext(next)} mobileConnect={platformEnabled()} linkOrigin={approvalOrigin()} downloads={appDownloads()} />;
}
