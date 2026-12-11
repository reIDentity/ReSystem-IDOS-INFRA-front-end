import Link from "next/link";
import { whyBuyFor } from "@/data/project-why-buy";
import { Container } from "./Container";

/** Home page: both products side by side, compact — pitch line, why buy and product details. Visible without login. */
const PRODUCTS = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", href: "/projects/idos-d940abd9257c" },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", href: "/projects/infra-global-ec7162961b87" },
];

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
                {why.pitch && <p className="home-product-pitch"><strong>{why.pitch.headline}</strong> {why.pitch.line}</p>}
                <div className="home-product-lists">
                  <div><h4>Why buy</h4><ul>{why.reasons.map(r => <li key={r.title} title={r.text}>{r.title}</li>)}</ul></div>
                  <div><h4>Product details</h4><ul>{why.details.map(d => <li key={d.title} title={d.text}>{d.title}</li>)}</ul></div>
                </div>
                <Link className="home-product-link" href={product.href}>See {product.title} and buy shares →</Link>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
