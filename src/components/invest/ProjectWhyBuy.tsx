import type { ProjectWhyBuy as Content, WhyBuyPoint } from "@/data/project-why-buy";
import overview from "./ProjectOverviewDesign.module.css";
import styles from "./ProjectWhyBuy.module.css";

function Points({ points, tone }: { points: WhyBuyPoint[]; tone: "details" | "reasons" }) {
  return <ol className={`${styles.grid} ${tone === "reasons" ? styles.reasons : styles.details}`}>
    {points.map((point, index) => <li key={point.title}>
      <span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      <p><strong>{point.title}</strong><span>{point.text}</span></p>
    </li>)}
  </ol>;
}

/** Product details and reasons to buy for one project; the header's "Why buy" link targets #why-buy. */
export function ProjectWhyBuy({ title, content }: { title: string; content: Content }) {
  return <section id="why-buy" className={`${overview.card} ${styles.whyBuy}`} aria-label={`Why buy ${title}`}>
    <div className={styles.heading}><span className={overview.label}>Why buy · {title}</span><span className={styles.tagline}>{content.tagline}</span></div>
    <h3 className={styles.subheading}>Product details</h3>
    <Points points={content.details} tone="details" />
    <h3 className={styles.subheading}>Why buy</h3>
    <Points points={content.reasons} tone="reasons" />
  </section>;
}
