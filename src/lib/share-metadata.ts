import type { Metadata } from "next";

/**
 * Public address used for canonical links, the sitemap and share previews only.
 * It is separate from PLATFORM_APP_ORIGIN, which guards sign-in and API requests.
 */
const DEFAULT_SITE_ORIGIN = "https://resystem-idos-infra-front-end.vercel.app";
/** `PUBLIC_SITE_ORIGIN` (an https origin) moves canonical links when a custom domain is attached. */
function siteOrigin() {
  const value = typeof process === "undefined" ? undefined : process.env.PUBLIC_SITE_ORIGIN;
  if (!value) return DEFAULT_SITE_ORIGIN;
  try { const url = new URL(value); return url.protocol === "https:" && url.origin === value.replace(/\/$/, "") ? url.origin : DEFAULT_SITE_ORIGIN; } catch { return DEFAULT_SITE_ORIGIN; }
}
export const SITE_ORIGIN = siteOrigin();
export const SITE_NAME = "reSystem Investment";
export const SHARE_TITLE = "reSystem Investment — Own project fractions";
export const SHARE_DESCRIPTION =
  "Explore published reSystem projects and buy fractions on BNB Smart Chain, Ethereum and TRON. Sign in with reID and pick the products you believe in.";

/** Source: docs/design/social-share-image.html. */
export const SHARE_IMAGE = {
  url: `${SITE_ORIGIN}/images/social-share.png`,
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "reSystem Investment logo on blue with the words: Own project fractions. Explore published projects",
};

/** Next replaces a parent's whole openGraph object, so every page that sets its own must spread this. */
export const shareOpenGraph = {
  type: "website",
  siteName: SITE_NAME,
  locale: "en_US",
  title: SHARE_TITLE,
  description: SHARE_DESCRIPTION,
  images: [SHARE_IMAGE],
} satisfies Metadata["openGraph"];

export const shareTwitter = {
  card: "summary_large_image",
  title: SHARE_TITLE,
  description: SHARE_DESCRIPTION,
  images: [SHARE_IMAGE],
} satisfies Metadata["twitter"];
