/**
 * DEMO MODE — simulates reID sign-in, reID creation and every investor action (buy, claim,
 * deposit, support) while the reID SDK Connect login is being fixed.
 *
 * The real reID code is untouched. To go back to it, set NEXT_PUBLIC_DEMO_MODE=false in
 * Vercel (Production) and redeploy — or change the default below to `false`.
 */
function demoFlag(): string | undefined {
  // Next.js inlines this value at build time; outside Next (unit tests) there is no `process`, so demo is off.
  try { return process.env.NEXT_PUBLIC_DEMO_MODE; } catch { return "false"; }
}
export const DEMO_MODE = demoFlag() !== "false";
export const DEMO_COOKIE = "resystem_demo_session";

export type DemoIdentity = { name: string; email?: string };

export function encodeDemoIdentity(identity: DemoIdentity): string {
  return encodeURIComponent(JSON.stringify({ name: identity.name.slice(0, 60), email: identity.email?.slice(0, 120) }));
}
export function decodeDemoIdentity(value: string | undefined | null): DemoIdentity | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as DemoIdentity;
    return typeof parsed.name === "string" && parsed.name.trim() ? { name: parsed.name.trim(), email: parsed.email } : null;
  } catch { return null; }
}
export function demoUserId(name: string): string {
  return `demo-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "investor"}`;
}
export function demoWallet(name: string): { evm: string; tron: string } {
  let h = 2166136261;
  for (const c of name.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const hex = Array.from({ length: 5 }, (_, i) => ((h >>> 0) ^ Math.imul(i + 1, 2654435761)) >>> 0).map(n => n.toString(16).padStart(8, "0")).join("");
  const b58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const tron = "T" + Array.from(hex + hex, ch => b58[parseInt(ch, 16) * 3 % 58]).join("").slice(0, 33);
  return { evm: `0x${hex}`, tron };
}
