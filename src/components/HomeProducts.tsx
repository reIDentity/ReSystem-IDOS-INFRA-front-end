"use client";

import Link from "next/link";
import { useState } from "react";
import { whyBuyFor } from "@/data/project-why-buy";
import { Container } from "./Container";
import simple from "./invest/PublicProjectSimple.module.css";

/** Home page product pitch + why buy, visible without login. One tab per product. */
const PRODUCTS = [
  { id: "d940abd9-257c-4776-9bd3-38cf07208476", title: "IDOS", href: "/projects/idos-d940abd9257c" },
  { id: "ec716296-1b87-4df7-aa87-8e645ceffbee", title: "INFRA Global", href: "/projects/infra-global-ec7162961b87" },
];

export function HomeProducts() {
  const [active, setActive] = useState(0);
  const product = PRODUCTS[active];
  const why = whyBuyFor(product.id);
  return (
    <section id="products" className="home-products py-5">
      <Container>
        <div className="home-products-head">
          <h2>Our products</h2>
          <div className="home-products-tabs" role="tablist" aria-label="Products">
            {PRODUCTS.map((p, i) => <button key={p.id} type="button" role="tab" aria-selected={i === active} className={i === active ? "on" : ""} onClick={() => setActive(i)}>{p.title}</button>)}
          </div>
        </div>
        {why && <div className={simple.page} role="tabpanel" aria-label={product.title}>
          {why.pitch && <div className={`${simple.card} ${simple.pitch}`}>
            <span className={simple.eyebrow}>Product · {product.title}</span>
            <h2>{why.pitch.headline}</h2>
            <p className={simple.pitchLine}>{why.pitch.line}</p>
            <ol className={simple.flow} aria-label="How value flows">{why.pitch.flow.map(step => <li key={step}>{step}</li>)}</ol>
            <ul className={simple.points}>{why.pitch.points.map(pt => <li key={pt.title}><strong>{pt.title}</strong><span>{pt.text}</span></li>)}</ul>
            {why.pitch.chips?.map(group => <div className={simple.chips} key={group.label}><span>{group.label}</span>{group.items.map(item => <b key={item}>{item}</b>)}</div>)}
          </div>}
          <div className={`${simple.card} home-products-why`}>
            <span className={simple.eyebrow}>{why.tagline}</span>
            <h2>Why buy {product.title}</h2>
            <ul className={simple.reasons}>{why.reasons.map((r, i) => <li key={r.title}><b>{String(i + 1).padStart(2, "0")}</b><strong>{r.title}</strong><span>{r.text}</span></li>)}</ul>
            <h3>What it does</h3>
            <ul className={simple.details}>{why.details.map(d => <li key={d.title}><strong>{d.title}</strong><span>{d.text}</span></li>)}</ul>
            <Link className="home-products-cta" href={product.href}>See {product.title} and buy shares →</Link>
          </div>
        </div>}
      </Container>
    </section>
  );
}
