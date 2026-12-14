"use client";

import { useRef, useState } from "react";
import { ActionFeedbackProvider, useActionError } from "../ActionFeedback";
import { ReidDeviceSignIn } from "../invest/ReidDeviceSignIn";
import { CreateReid, type AppDownloads } from "../invest/CreateReid";
import { Modal } from "../invest/InvestorUI";
import { deviceRequest, validDeviceSignIn, type DeviceSignIn } from "@/lib/reid/device";
import { DEMO_MODE } from "@/lib/demo";
import { DemoCreate, DemoSignIn } from "./DemoReid";
import "../../app/invest/investor.css";
import "../invest/SignIn.css";

type Props = { next: string; mobileConnect: boolean; linkOrigin: string; downloads: AppDownloads };

/**
 * The entry screen's two actions, without a second page: "Login with reID" starts reID sign-in
 * straight away (QR / browser popup on desktop, the reID app on phones) and "Create reID" opens
 * registration in a popup.
 */
function Actions({ next, mobileConnect, linkOrigin, downloads }: Props) {
  const [device, setDevice] = useState<{ authorization: DeviceSignIn; csrfToken: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const starting = useRef(false);
  const startForm = useRef<HTMLFormElement>(null);
  const [error, setError] = useActionError();

  const [demoLogin, setDemoLogin] = useState<string | null>(null);
  async function login() {
    if (DEMO_MODE) { setDemoLogin(""); return; }
    if (starting.current) return;
    const phone = window.matchMedia?.("(pointer: coarse)").matches;
    if (!mobileConnect || phone) { setConnecting(true); startForm.current?.submit(); return; }
    starting.current = true; setConnecting(true); setError("");
    try {
      const session = await deviceRequest<{ csrfToken: string }>("GET", "auth/session");
      if (typeof session.csrfToken !== "string" || !session.csrfToken) throw new Error("Refresh this page before signing in.");
      const authorization = await deviceRequest<DeviceSignIn>("POST", "auth/reid/device", session.csrfToken);
      if (!validDeviceSignIn(authorization, linkOrigin)) throw new Error("The sign-in code could not be verified. Please try again.");
      setDevice({ authorization, csrfToken: session.csrfToken });
    } catch (problem) { setError(problem instanceof Error ? problem.message : "reID sign-in is unavailable. Please try again."); }
    finally { starting.current = false; setConnecting(false); }
  }

  return <>
    {/* Phones (and setups without the browser QR flow) go straight to reID: the API route redirects to it. */}
    <form ref={startForm} action="/api/auth/reid/start" method="get" hidden><input type="hidden" name="next" value={next} /></form>
    <div className="access-ctas access-ctas-two">
      <button type="button" className="access-cta access-cta-primary" onClick={() => void login()} disabled={connecting}>{connecting ? "Connecting…" : "Login with reID"}</button>
      <button type="button" className="access-cta" onClick={() => setCreating(true)}>Create reID</button>
    </div>
    {error ? <p className="access-error" role="alert">{error}</p> : null}
    {/* The investor app's tokens and button styles, without its page layout. */}
    <div className="investor-app access-modal-scope">
      {DEMO_MODE && demoLogin !== null ? <DemoSignIn next={next} initialName={demoLogin} onClose={() => setDemoLogin(null)} /> : null}
      {DEMO_MODE && creating ? <DemoCreate next={next} onClose={() => setCreating(false)} /> : null}
      {device ? <ReidDeviceSignIn {...device} next={next} onClose={() => setDevice(null)} /> : null}
      {!DEMO_MODE && creating ? <Modal title="Join Exclusive Seed" onClose={() => setCreating(false)}><div className="access-create"><CreateReid downloads={downloads} onBack={() => { setCreating(false); void login(); }} /></div></Modal> : null}
    </div>
  </>;
}

export function AccessActions(props: Props) { return <ActionFeedbackProvider><Actions {...props} /></ActionFeedbackProvider>; }
