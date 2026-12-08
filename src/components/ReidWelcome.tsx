"use client";

import { useSyncExternalStore, useState } from "react";
import { WELCOME_COOKIE } from "@/lib/site-access";

const noSubscribe = () => () => {};
const hasWelcome = () => document.cookie.split(";").some(c => c.trim().startsWith(`${WELCOME_COOKIE}=`));

/** After a password unlock, invite the visitor to sign up for reID (needed to invest). Shown once. */
export function ReidWelcome() {
  const pending = useSyncExternalStore(noSubscribe, hasWelcome, () => false);
  const [closed, setClosed] = useState(false);
  if (!pending || closed) return null;
  const done = () => { document.cookie = `${WELCOME_COOKIE}=; Max-Age=0; Path=/`; setClosed(true); };
  return (
    <div className="reid-welcome" role="dialog" aria-modal="true" aria-labelledby="reid-welcome-title">
      <div className="reid-welcome-card">
        <h2 id="reid-welcome-title">Welcome to Exclusive Seed</h2>
        <p>To invest, sign up for reID. One account for login, KYC and your investor wallet, and next time you can skip the password.</p>
        <a className="reid-welcome-primary" href="/invest?create=1" onClick={done}>Sign up for reID</a>
        <a className="reid-welcome-secondary" href="/invest" onClick={done}>I already have reID</a>
        <button type="button" className="reid-welcome-later" onClick={done}>Later</button>
      </div>
    </div>
  );
}
