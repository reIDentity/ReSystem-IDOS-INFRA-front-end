import Image from "next/image";
import Link from "next/link";
import "./access.css";

/**
 * Step 1 of the site: the only way in is a reID account. No password, no access requests —
 * visitors either sign in with reID or create one, then land in their dashboard.
 */
export function AccessGate({ next }: { next: string }) {
  const target = next && next !== "/" ? next : "/invest/home";
  const signIn = `/invest?next=${encodeURIComponent(target)}`;
  const create = `/invest?create=1&next=${encodeURIComponent(target)}`;
  return (
    <main className="access-page">
      <section className="access-card">
        <div className="access-hero">
          <span className="access-brand" aria-label="Private Invite Seed"><Image src="/images/access/investment-mark.svg" alt="" width={18} height={19} /><span>Private Invite Seed</span></span>
          <div className="access-visual">
            <Image src="/images/access/invite-campus.jpg" alt="" fill priority sizes="(max-width: 640px) 90vw, 400px" />
          </div>
        </div>
        <h1>Exclusive Invite Only</h1>
        <p className="access-sub">Sign in with your reID to enter, or create one in a minute.</p>
        <div className="access-ctas access-ctas-two">
          <Link className="access-cta access-cta-primary" href={signIn} prefetch={false}>Login with reID</Link>
          <Link className="access-cta" href={create} prefetch={false}>Create reID</Link>
        </div>
      </section>
    </main>
  );
}
