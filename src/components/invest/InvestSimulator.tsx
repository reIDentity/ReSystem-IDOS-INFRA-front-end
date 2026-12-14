"use client";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { CART_KEY, SLOTS, useSlot, type Slot } from "./ProductSlots";
import "./InvestSimulator.css";

type View = "both" | string;
const usd = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT`;
const read = (): Record<string, number> => { try { return JSON.parse(window.localStorage.getItem(CART_KEY) || "{}") || {}; } catch { return {}; } };

/** "How much should you invest?" for each product and both together, from live prices and supply. */
export function InvestSimulator() {
  const a = useSlot(SLOTS[0]), b = useSlot(SLOTS[1]);
  const slots = [a, b];
  const [view, setView] = useState<View>("both");
  const [blocks, setBlocks] = useState<Record<string, number>>({});
  const cart = useSWR(CART_KEY, read, { revalidateOnFocus: false });
  const shown = view === "both" ? slots : slots.filter(s => s.id === view);
  const qty = (s: Slot) => Math.max(s.minimum, blocks[s.id] ?? s.minimum);
  const max = (s: Slot) => Math.max(s.minimum, Math.min(s.available, 1000));
  const rows = shown.map(s => ({ s, n: qty(s), cost: (s.price ?? 0) * qty(s) }));
  const total = rows.reduce((t, r) => t + r.cost, 0), count = rows.reduce((t, r) => t + r.n, 0);
  function addAll() {
    const next = { ...(cart.data ?? read()) };
    for (const r of rows) next[r.s.id] = r.n;
    try { window.localStorage.setItem(CART_KEY, JSON.stringify(next)); } catch { /* storage may be unavailable */ }
    void cart.mutate(next, { revalidate: false });
    document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  return (
    <section className="sim" aria-label="Investment simulator">
      <div className="sim-left">
        <h2>How much should you invest?</h2>
        <p>Pick a product, or both, and the number of blocks to see what you pay, what you own and when income starts.</p>
        <div className="sim-tabs" role="tablist" aria-label="Product">
          {[{ id: "both", title: "Both projects" }, ...slots].map(t => <button type="button" role="tab" key={t.id} aria-selected={view === t.id} onClick={() => setView(t.id)}>{t.title}</button>)}
        </div>
        {shown.map(s => {
          const n = qty(s), m = max(s), fill = m > s.minimum ? ((n - s.minimum) / (m - s.minimum)) * 100 : 0;
          return (
            <div key={s.id} className={`sim-slider ps-${s.tone}`}>
              <div className="sim-slider-head"><b>{s.title}</b><span>{n.toLocaleString("en-US")} {n === 1 ? "block" : "blocks"} · <strong>{s.price ? usd(n * s.price) : "—"}</strong></span></div>
              <input type="range" min={s.minimum} max={m} value={n} aria-label={`${s.title} blocks`} style={{ "--fill": `${fill}%` } as React.CSSProperties} onChange={e => setBlocks(p => ({ ...p, [s.id]: Number(e.target.value) }))} disabled={!s.open} />
              <div className="sim-picks">{[1, 5, 10, 50].map(k => k * s.minimum).filter(v => v <= m).map(v => <button type="button" key={v} aria-pressed={n === v} onClick={() => setBlocks(p => ({ ...p, [s.id]: v }))}>{v} · {s.price ? usd(v * s.price) : "—"}</button>)}</div>
            </div>
          );
        })}
      </div>
      <div className="sim-right">
        <div className="sim-tiles">
          <div><small>You get</small><strong>{count.toLocaleString("en-US")} {count === 1 ? "block" : "blocks"}</strong></div>
          <div><small>You pay</small><strong>{usd(total)}</strong></div>
          <div className="sim-green"><small>Income starts</small><strong>20 Feb 2027</strong></div>
          <div className="sim-green"><small>Income period</small><strong>Lifelong</strong></div>
        </div>
        <div className="sim-own">
          <p>What you would own</p>
          {rows.map(r => {
            const share = r.s.total ? (r.n / r.s.total) * 100 : 0;
            return <div key={r.s.id} className={`sim-own-row ps-${r.s.tone}`}>
              <div><b>{r.s.title}</b><span>{r.s.total ? `${share.toLocaleString("en-US", { maximumFractionDigits: 3 })}% of the project` : "—"}</span></div>
              <div className="sim-meter"><i style={{ width: `${Math.min(100, Math.max(share * 20, 2))}%` }} /></div>
              <small>{r.n.toLocaleString("en-US")} of {r.s.total?.toLocaleString("en-US") ?? "—"} blocks · paid from the whole {r.s.title} ecosystem</small>
            </div>;
          })}
        </div>
        {view === "both"
          ? <button type="button" className="sim-cta" onClick={addAll}>Add both to cart · {usd(total)}</button>
          : <Link className="sim-cta" href={`/invest/products/${rows[0]?.s.id}?qty=${rows[0]?.n ?? 1}#invest`}>Invest {usd(total)} in {rows[0]?.s.title}</Link>}
        <p className="sim-note">Prices are in USDT, excluding network fees. Income comes from future project revenue from 20 Feb 2027; returns are not guaranteed.</p>
      </div>
    </section>
  );
}
