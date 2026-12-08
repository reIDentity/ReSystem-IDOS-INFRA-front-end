"use client";
import type { CSSProperties } from "react";
import { Container } from "./Container";
import { HeroVisual } from "./HeroVisual";
import { SplitWords } from "./SplitWords";
import { RotatingWord } from "./RotatingWord";


export function Hero() {
  return (
    <section className="hero-section pt-10 sm:pt-14">
      <Container>
        <p style={{ "--d": "60ms" } as CSSProperties} className="hero-lead enter text-[20px] leading-[1.3] font-medium text-[#9c9c9c] sm:text-[28px]">
          Invest in the ecosystem, not a single business.
        </p>
        <h1 className="hero-heading mt-3 max-w-[1100px] leading-[1.1] font-semibold tracking-[-0.02em] text-ink min-[420px]:text-[40px] text-[32px] sm:text-[64px]">
          <span className="sr-only">Invest in infrastructure: AI, Web3, wallet, blockchain, privacy and identity.</span>
          <span aria-hidden>
            <SplitWords text="Invest in" />{" "}
            <RotatingWord words={["AI", "Web3", "Wallet", "Blockchain", "Privacy", "Identity"]} className="hero-rotating" />
            <span className="hero-infra block leading-[1.02] font-bold tracking-[-0.035em] text-brand">
              <SplitWords text="INFRASTRUCTURE." start={3} />
            </span>
          </span>
        </h1>

        <HeroVisual />

      </Container>
    </section>
  );
}
