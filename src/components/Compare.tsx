"use client";
import type { CSSProperties } from "react";
import { Container } from "./Container";
import { Reveal } from "./Reveal";

import { useLanding } from "./LandingData";

const comparisonRows = [
  ["What you hold", "Equity in the ecosystem", "A share of product incomes"],
  ["Where it grows from", "The full ecosystem, not a single project", "Revenue across the full ecosystem, not a single project"],
  ["Income starts", "Grows with the ecosystem", "From 20 February 2027"],
  ["Minimum ticket", "—", "Lifelong income, no end date"],
  ["Buy, list or sell", "On the marketplace", "On the marketplace"],
  ["Custody", "Shares in your own wallet", "Shares in your own wallet"],
];

export function Compare() {
  const { totals } = useLanding();
  const minimum = totals.minimum === "—" ? "—" : `${totals.minimum} USDT`;
  const rows = comparisonRows.map(row => row[0] === "Minimum ticket" ? [row[0], minimum, row[2]] : row);
  return (
    <section id="advantages" className="mt-20 scroll-mt-24">
      <Container>
        <Reveal>
        <div className="comparison-panel rounded-[20px] border border-line bg-white p-4 sm:p-5">
          <h2 className="font-display text-[34px] font-extrabold tracking-tight text-ink">What you can expect</h2>
          <p className="comparison-description mt-2 text-[17px] text-ink-soft">
            Two ways to earn, both growing with the full ecosystem.
          </p>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead>
                <tr>
                  <th className="w-[26%] bg-[#f4f4f5] p-4" />
                  <th className="w-[37%] rounded-t-2xl bg-lime-soft p-4 font-display text-[13px] font-bold text-ink">
                    Equity
                  </th>
                  <th className="bg-[#f4f4f5] p-4 font-display text-[13px] font-semibold text-ink-soft">Product Incomes</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, a, b], i) => (
                  <tr
                    key={label}
                    data-cascade
                    style={{ "--i": i } as CSSProperties}
                    className="group border-b border-line transition-colors duration-500 last:border-0 hover:bg-[#fafafa]"
                  >
                    <th scope="row" className="px-4 py-4 font-display text-[14px] font-bold text-ink">
                      {label}
                    </th>
                    <td className="bg-lime-wash px-4 py-4 font-display text-[14px] font-medium text-ink transition-colors duration-500 group-hover:bg-brand/20">{a}</td>
                    <td className="px-4 py-4 font-display text-[14px] text-ink-soft">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </Reveal>
      </Container>
    </section>
  );
}
