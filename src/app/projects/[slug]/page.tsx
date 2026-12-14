import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { REID_SESSION_COOKIES } from "@/lib/site-access";
import { PublicProject } from "@/components/invest/PublicProject";
import { getPublicProject } from "@/lib/platform/public-project-server";
import { projectArtworkUrl } from "@/lib/platform/media";
import { SHARE_IMAGE, SITE_ORIGIN, shareOpenGraph, shareTwitter } from "@/lib/share-metadata";

type Props = { params: Promise<{ slug: string }> };
// Resolve redirects before streaming, including the legacy UUID URL's HTTP 308.
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getPublicProject((await params).slug);
  if (!found) notFound();
  const { project, canonical } = found;
  const url = new URL(canonical, SITE_ORIGIN).toString();
  const title = `${project.title} — Investment`;
  const description = project.description.replace(/\s+/g, " ").trim().slice(0, 160);
  const image = project.media?.find(m => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid));
  const images = [image ? { url: new URL(projectArtworkUrl(project.id, image.cid), SITE_ORIGIN).toString(), alt: project.title } : SHARE_IMAGE];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { ...shareOpenGraph, title, description, url, images },
    twitter: { ...shareTwitter, title, description, images },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const found = await getPublicProject(slug);
  if (!found) notFound();
  if (`/projects/${slug}` !== found.canonical) permanentRedirect(found.canonical);
  // Signed-in investors see projects inside their dashboard, never the public page.
  const jar = await cookies();
  if (REID_SESSION_COOKIES.some(name => jar.get(name)?.value)) redirect(`/invest/products/${found.project.id}`);
  return <PublicProject key={found.project.id} id={found.project.id} initialProject={found.project} />;
}
