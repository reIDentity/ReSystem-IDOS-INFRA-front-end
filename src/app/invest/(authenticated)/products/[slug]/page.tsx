import { redirect } from "next/navigation";
import { InvestorProduct } from "@/components/invest/ProductDetail";
import { getPublicProject } from "@/lib/platform/public-project-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const qty = (await searchParams).qty;
  // Public links use readable slugs (idos-d940abd9257c); the platform API needs the project id.
  if (!UUID.test(slug)) {
    const found = await getPublicProject(slug).catch(() => null);
    if (found) redirect(`/invest/products/${found.project.id}${typeof qty === "string" && /^\d{1,6}$/.test(qty) ? `?qty=${qty}` : ""}`);
  }
  return <InvestorProduct key={slug} id={slug} />;
}

// Validate the backend session at request time on every protected navigation.
export const instant = false;
