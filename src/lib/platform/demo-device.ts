"use client";
/** DEMO_MODE: answers the reID device sign-in locally, behind the unchanged "Connect with reID" popup. */
import QRCode from "qrcode";

let startedAt = 0;
let approveNow = false;
const code = () => Array.from({ length: 8 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("").replace(/^(.{4})/, "$1-");

/** "Continue in your browser" — treat the request as approved on the next status check. */
export function demoDeviceApproveNow() { approveNow = true; }

export async function demoDevice<T>(method: string, path: string): Promise<T> {
  if (path === "auth/session") return { csrfToken: "session" } as T;
  if (path === "auth/reid/device" && method === "POST") {
    startedAt = Date.now(); approveNow = false;
    const userCode = code();
    const verificationUrl = `https://app.reidentity.net/connect/device?user_code=${userCode}`;
    const qrDataUrl = await QRCode.toDataURL(verificationUrl, { width: 480, margin: 1, errorCorrectionLevel: "M" });
    return { status: "pending", userCode, verificationUrl, qrDataUrl, interval: 5, expiresAt: new Date(Date.now() + 10 * 60000).toISOString() } as T;
  }
  if (path === "auth/reid/device/poll") {
    if (approveNow || Date.now() - startedAt > 4000) {
      const r = await fetch("/api/demo/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Investor" }) });
      if (!r.ok) throw new Error("We couldn’t connect to reID. Please try again shortly.");
      return { status: "approved" } as T;
    }
    return { status: "pending", interval: 5 } as T;
  }
  return {} as T;
}
