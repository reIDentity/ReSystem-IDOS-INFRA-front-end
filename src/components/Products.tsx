"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { whyBuyFor } from "@/data/project-why-buy";
import { flushSync } from "react-dom";
import Image from "next/image";
import { useLanding } from "./LandingData";
import type { LandingProject } from "@/lib/platform/landing-data";
import { Container } from "./Container";
import { Reveal } from "./Reveal";
import { useInView } from "@/hooks/motion";
import { categories, orderedCatalogue, productForProject, projectCategory } from "@/data/products";
import { cardDescription } from "@/data/project-copy";
import { PROJECT_PICTURE } from "@/data/project-pictures";
import { projectArtworkUrl } from "@/lib/platform/media";
import { catalogueProjectPath, publicProjectPath } from "@/lib/platform/public-project";

function ProductCard({ row, publicPath }: { row: LandingProject; publicPath?: string }) {
  const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
  const { project, stats } = row;
  const product = productForProject(project.id);
  const image = project.media?.find(m => m.mimeType.startsWith("image/") && /^[a-zA-Z0-9]{32,120}$/.test(m.cid));
  const publicArtwork = image ? projectArtworkUrl(project.id, image.cid) : null;
  const artwork = PROJECT_PICTURE[project.id] ?? (publicArtwork && publicArtwork !== failedArtwork ? publicArtwork : product?.image);
  const badge = project.deploymentMode === "MULTICHAIN" ? stats.stage ?? "Checking sales…" : "INFRA · coming soon";
  const live = stats.stage === "Pre-sale open" || stats.stage === "Public sale open";
  return (
    <a
      href={publicPath ?? publicProjectPath(project.id, project.title)}
      aria-label={`View ${project.title} project details`}
      data-spotlight
      data-tilt
      className="product-card group relative flex h-full flex-col rounded-[22px] bg-white p-2.5 shadow-[0_1px_0_rgba(0,0,0,0.03)]"
    >
      <div className="product-cover relative h-[150px] overflow-hidden rounded-2xl">
        <div
          className="absolute inset-0 transition-transform duration-[1200ms] ease-[var(--ease-smooth)] group-hover:scale-[1.06] group-focus-within:scale-[1.06]"
          style={{ background: product?.art ?? "#eef0f4" }}
        >
          {artwork && (
            <Image
              src={artwork}
              unoptimized={artwork === publicArtwork || artwork.endsWith(".svg")}
              onError={publicArtwork ? () => setFailedArtwork(publicArtwork) : undefined}
              alt=""
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-cover"
            />
          )}
        </div>
        <span
          className={`product-badge absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-display text-[11px] font-semibold ${live ? "text-forest" : "text-ink-soft"}`}
          aria-label={`Sale status: ${badge}`}
        >
          {live ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-forest" /> : null}
          {badge}
        </span>
      </div>
      <div className="product-content flex flex-1 flex-col px-2 pt-3 pb-2">
        <h3 className="font-display text-[20px] leading-tight font-extrabold text-ink">{project.title}</h3>
        <p className="product-category mt-0.5 text-[14px] text-muted">{projectCategory(row) ?? "Project"}</p>
        <p className="product-description mt-3 min-h-[2.75em] text-[17px] leading-snug text-ink-soft">{cardDescription(project)}</p>
        {whyBuyFor(project.id) && <div className="product-why"><strong>Why buy</strong><ul>{whyBuyFor(project.id)!.reasons.map(r => <li key={r.title}>{r.title}</li>)}</ul></div>}
        <dl className="product-stats mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#f1f4f9] px-3 py-3">
          <div>
            <dt className="text-[11px] whitespace-nowrap text-muted">Revenue/mo</dt>
            <dd className="font-display text-[15px] font-bold text-ink" title={stats.revenueTitle} aria-label={stats.revenue === "—" ? "Unavailable" : undefined}>{stats.revenue}</dd>
          </div>
          <div>
            <dt className="text-[11px] whitespace-nowrap text-muted">Estimated ROI</dt>
            <dd className="font-display text-[15px] font-bold text-forest" title={stats.yieldTitle} aria-label={stats.yieldPace === "—" ? "Unavailable" : undefined}>{stats.yieldPace}</dd>
          </div>
          <div>
            <dt className="text-[11px] whitespace-nowrap text-muted">Sold</dt>
            <dd className="font-display text-[15px] font-bold text-ink" title={stats.soldTitle} aria-label={stats.sold === "—" ? "Unavailable" : undefined}>{stats.sold}</dd>
          </div>
        </dl>
        {project.businessOpportunity && <p className="mt-2 text-[14px] text-muted">{project.currentPhase??"No active phase"} · {project.phaseRemaining} blocks remaining · {project.reservedBlocks} Sold out</p>}
        <span
          className="product-link mt-5 flex items-center justify-between font-display text-[14px] font-bold text-brand underline-offset-4 group-hover:underline group-focus-visible:underline"
        >
          See where, why and how much{" "}
          <span aria-hidden="true" className="transition-transform duration-500 ease-[var(--ease-spring)] group-hover:translate-x-1.5 group-focus-within:translate-x-1.5">→</span>
        </span>
      </div>
    </a>
  );
}

/** Lime pill that slides under the active tab instead of each tab repainting on its own. */
function useTabPill(active: string) {
  const list = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const btn = el.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!btn) return;
      setPill({
        width: btn.offsetWidth,
        height: btn.offsetHeight,
        transform: `translate3d(${btn.offsetLeft}px, ${btn.offsetTop}px, 0)`,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  return [list, pill] as const;
}

export function Products() {
  const [active, setActive] = useState<(typeof categories)[number]>("All");
  const { projects, loading, error, retry } = useLanding();
  // Brand artwork/categories are presentation metadata only; catalogue membership comes exclusively from published records.
  const ordered = projects ? orderedCatalogue(projects) : [];
  const visible = active === "All" ? ordered : ordered.filter(row => projectCategory(row) === active);
  const requestedCategory = useRef<(typeof categories)[number]>("All");
  const [list, pill] = useTabPill(active);
  const [grid, gridIn] = useInView<HTMLDivElement>();

  /** Cards that stay glide to their new slots, the rest fade through (View Transitions where supported). */
  const choose = (c: (typeof categories)[number]) => {
    if (c === requestedCategory.current) return;
    requestedCategory.current = c;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduced) return setActive(c);
    // A skipped transition (hidden tab, rapid clicks) still applies the update; it just rejects `ready`.
    document.startViewTransition(() => flushSync(() => setActive(c))).ready.catch(() => {});
  };

  return (
    <section id="where" className="mt-24 scroll-mt-24">
      <Container>
        <Reveal variant="blur">
          <h2 className="text-[34px] font-semibold tracking-tight text-ink sm:text-[40px]">Where you can invest</h2>
        </Reveal>
        <Reveal variant="blur" delay={80}>
          <p className="section-description mt-4 max-w-[820px] text-[21px] leading-snug text-ink-soft">
            Projects across finance, real-world assets, identity and services, with confirmed revenue you can check before you buy.
          </p>
        </Reveal>

        <Reveal delay={140}>
          <div
            ref={list}
            role="tablist"
            aria-label="Product category"
            className="product-tabs relative mt-8 flex w-full flex-wrap gap-1 rounded-full bg-white p-1.5 sm:w-fit"
          >
            {pill && (
              <span
                aria-hidden
                className="product-tab-indicator absolute top-0 left-0 rounded-full bg-lime shadow-[0_6px_14px_-8px_rgba(120,170,0,0.9)] transition-[transform,width,height] duration-500 ease-[var(--ease-spring)]"
                style={pill}
              />
            )}
            {categories.map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={active === c}
                onClick={() => choose(c)}
                className={`relative rounded-full px-5 py-2.5 font-display text-[14px] font-semibold transition-[color,background-color,transform] duration-300 active:scale-95 ${
                  active === c ? "text-white" : "text-ink-soft hover:bg-ink/5"
                } ${!pill && active === c ? "bg-lime" : ""}`}
              >
                {c}
              </button>
            ))}
          </div>
        </Reveal>

        <div ref={grid} className="product-grid mt-5 grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {!visible.length && <p role="status" className="text-[17px] text-ink-soft sm:col-span-2 lg:col-span-3 xl:col-span-4">{loading ? "Loading published projects…" : error ? <>Published projects are unavailable. <button type="button" className="text-brand underline" onClick={retry}>Try again</button></> : "No published projects in this category yet."}</p>}
          {visible.map((p, i) => (
            <div
              key={p.project.id}
              data-reveal="up"
              data-in={gridIn}
              style={
                {
                  "--d": `${Math.min(i, 7) * 60}ms`,
                  viewTransitionName: `product-${p.project.id}`,
                  viewTransitionClass: "product-card",
                } as CSSProperties
              }
            >
              <ProductCard row={p} publicPath={catalogueProjectPath(p.project, projects?.map(row => row.project) ?? [])} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
