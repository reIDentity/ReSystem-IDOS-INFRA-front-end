import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { whyBuyFor, type WhyBuyPoint } from "@/data/project-why-buy";
import { Container } from "./Container";

const PRODUCTS = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", href: "/projects/idos-d940abd9257c" },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", href: "/projects/infra-global-ec7162961b87" },
];

function PointList({ title, points }: { title: string; points: WhyBuyPoint[] }) {
  return (
    <div className="home-product-points">
      <h4>{title}</h4>
      <ul>{points.map(point => <li key={point.title}><strong>{point.title}</strong><span>{point.text}</span></li>)}</ul>
    </div>
  );
}

export function HomeProducts() {
  return (
    <section id="products" className="home-products py-5">
      <Container>
        <h2 className="home-products-title">Our products</h2>
        <div className="home-products-grid">
          {PRODUCTS.map(product => {
            const why = whyBuyFor(product.id);
            if (!why) return null;
            return (
              <article key={product.id} className="home-product">
                <span className="home-product-tag">{why.tagline}</span>
                <h3>{product.title}</h3>
                {why.pitch && <p className="home-product-pitch">{why.pitch.headline}</p>}
                <details className="home-product-more">
                  <summary>Why buy and product details<ChevronDown aria-hidden="true" size={18} /></summary>
                  {why.pitch && <p className="home-product-line">{why.pitch.line}</p>}
                  <PointList title="Why buy" points={why.reasons} />
                  <PointList title="Product details" points={why.details} />
                </details>
                <Link className="home-product-cta btn rounded-full bg-brand font-display text-white" href={product.href}>
                  See {product.title} and buy shares<ArrowRight aria-hidden="true" size={16} />
                </Link>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
