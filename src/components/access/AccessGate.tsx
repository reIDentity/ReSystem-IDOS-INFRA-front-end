import Image from "next/image";
import { AccessActions } from "./AccessActions";
import type { AppDownloads } from "../invest/CreateReid";
import "./access.css";

/**
 * Step 1 of the site: the only way in is a reID account. No password, no access requests —
 * visitors either sign in with reID or create one, then land in their dashboard.
 */
export function AccessGate({ next, mobileConnect, linkOrigin, downloads }: { next: string; mobileConnect: boolean; linkOrigin: string; downloads: AppDownloads }) {
  const target = next.startsWith("/invest") ? next : "/invest/home";
  return (
    <main className="access-page">
      <div className="access-bg" aria-hidden="true"><span className="access-orb access-orb-1" /><span className="access-orb access-orb-2" /><span className="access-orb access-orb-3" /><span className="access-orb access-orb-4" /></div>
      <section className="access-card">
        <div className="access-hero">
          <span className="access-brand" aria-label="Private Invite Seed"><Image src="/images/access/investment-mark.svg" alt="" width={18} height={19} /><span>Private Invite Seed</span></span>
          <div className="access-visual">
            <Image src="/images/access/invite-campus.jpg" alt="" fill priority sizes="(max-width: 640px) 90vw, 400px" />
          </div>
        </div>
        <h1>Exclusive Invite Only</h1>
        <p className="access-sub">Sign in with your reID to enter, or create one in a minute.</p>
        <AccessActions next={target} mobileConnect={mobileConnect} linkOrigin={linkOrigin} downloads={downloads} />
      </section>
    </main>
  );
}
