"use client";
import type { CSSProperties } from "react";
import Image from "next/image";
import { Container } from "./Container";
import { HeroVisual } from "./HeroVisual";
import { SplitWords } from "./SplitWords";
import { RotatingWord } from "./RotatingWord";

import { useLanding } from "./LandingData";

export function Hero() {
  const { totals } = useLanding();
  const perks = [totals.minimum === "—" ? "Minimum investment —" : `From ${totals.minimum} USDT`, "No fraction transfer lock", "Revenue visible on-chain"];
  return (
    <section className="hero-section pt-10 sm:pt-14">
      <Container>
        <p style={{ "--d": "60ms" } as CSSProperties} className="hero-lead enter text-[20px] leading-[1.3] font-medium text-[#9c9c9c] sm:text-[28px]">
          Invest in the ecosystem, not a single business.
        </p>
        <h1 className="hero-heading mt-3 max-w-[1100px] leading-[1.1] font-semibold tracking-[-0.02em] text-ink min-[420px]:text-[40px] text-[32px] sm:text-[64px]">
          <span className="sr-only">Invest in tech infrastructure: AI, Web3, wallet, blockchain, privacy and identity.</span>
          <span aria-hidden>
            <SplitWords text="Invest in" />{" "}
            <RotatingWord words={["Tech", "AI", "Web3", "Wallet", "Blockchain", "Privacy", "Identity"]} className="text-brand" />
            <span className="hero-infra block leading-[1.02] font-bold tracking-[-0.035em] text-brand">
              <SplitWords text="INFRASTRUCTURE." start={3} />
            </span>
          </span>
        </h1>
        <p style={{ "--d": "220ms" } as CSSProperties} className="hero-description enter mt-6 max-w-[930px] text-lg leading-[1.45] text-ink-soft sm:text-[22px]">
          Buy fractions in published projects. Revenue deposited into each project’s pool is allocated to its current fraction holders. Review confirmed funding on-chain and claim your allocated rewards.
        </p>
        <ul className="hero-perks mt-5 flex flex-wrap gap-x-8 gap-y-2 text-[15px] text-ink-soft">
          {perks.map((p, i) => (
            <li key={p} style={{ "--d": `${300 + i * 60}ms` } as CSSProperties} className="enter group flex items-center gap-2">
              <Image src={`/images/figma/32-11707-${["45310", "08df5", "84aaf"][i]}.svg`} alt="" width={16.839} height={12.623} />
              {p}
            </li>
          ))}
        </ul>
        <div style={{ "--d": "480ms" } as CSSProperties} className="enter mt-5 flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink-soft" aria-label="Supported networks">
          <span className="mr-1">Live on</span>
          {["BNB Smart Chain", "Ethereum", "TRON"].map(name => (
            <span key={name} className="rounded-full border border-black/10 bg-white px-3 py-1 text-ink">{name}</span>
          ))}
          <span className="rounded-full border border-dashed border-black/20 px-3 py-1 text-[#9c9c9c]">INFRA · coming soon</span>
        </div>

        <HeroVisual />

        <div style={{ "--d": "420ms" } as CSSProperties} className="hero-actions enter mt-8 flex flex-wrap gap-3">
          <a
            href="#where"
            data-magnetic
            className="hero-primary btn btn-shine group inline-flex items-center gap-2 rounded-full bg-lime px-7 py-3.5 font-display text-[17px] font-semibold text-ink hover:shadow-[0_12px_28px_-12px_rgba(0,145,255,0.75)]"
          >
            Explore products
          </a>
        </div>
      </Container>
    </section>
  );
}
