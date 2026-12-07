/**
 * This front-end shares the reSystem backend but shows only a fixed set of projects.
 * Pure module: the server catalogue reader and the BFF proxy both apply it, so every
 * screen (landing, hero, calculator, explore, detail, sitemap) sees the same scope.
 */

/** IDOS and INFRA Global on the shared reSystem backend. */
export const DEFAULT_VISIBLE_PROJECT_IDS = [
  "d940abd9-257c-4776-9bd3-38cf07208476", // IDOS
  "ec716296-1b87-4df7-aa87-8e645ceffbee", // INFRA Global
] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `VISIBLE_PROJECT_IDS` (comma-separated UUIDs) overrides the default; invalid or empty values fall back to it. */
export function visibleProjectIds(env: Record<string, string | undefined> = typeof process === "undefined" ? {} : process.env): ReadonlySet<string> {
  const configured = (env.VISIBLE_PROJECT_IDS || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const ids = configured.length && configured.every(id => UUID.test(id)) ? configured : DEFAULT_VISIBLE_PROJECT_IDS;
  return new Set(ids.map(id => id.toLowerCase()));
}

export function projectVisible(id: unknown, env?: Record<string, string | undefined>) {
  return typeof id === "string" && visibleProjectIds(env).has(id.toLowerCase());
}

/** `projects`, `projects?cursor=…` → "list"; `projects/<id>[/…]` → that id; anything else → null. */
export function projectPathScope(path: string): { kind: "list" } | { kind: "project"; id: string } | null {
  const [route] = path.split("?", 1);
  if (route === "projects") return { kind: "list" };
  const match = /^projects\/([^/]+)(?:\/.*)?$/.exec(route);
  return match ? { kind: "project", id: match[1] } : null;
}
