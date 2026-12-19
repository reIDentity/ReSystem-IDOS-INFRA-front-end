"use client";

import { Compare } from "../Compare";
import { Container } from "../Container";
import { Hero } from "../Hero";
import { HowItWorks } from "../HowItWorks";
import { LandingData } from "../LandingData";
import { MotionEffects } from "../MotionEffects";
import { Products } from "../Products";

/** Exclusive Seed home for signed-in investors: the design, a short explanation, the two projects, how it works, what to expect. */
export function DashboardLanding() {
  return (
    <section className="dashboard-landing" aria-label="Exclusive Seed">
      <LandingData>
        <Hero />
        <Container>
          <div className="es-intro">
            <p className="es-intro-kicker">You are in Exclusive Seed</p>
            <h2>An early, private opportunity to own part of the technology behind the reSystem ecosystem</h2>
            <p>Each project here is a working product: digital identity, payments, wallets and blockchain infrastructure. You buy blocks (1 block = 1 share) during the Private Seed round, before the projects open to everyone. As the projects run and earn inside the ecosystem, shareholders receive their part of the revenue, paid in USD, from 20 February 2027.</p>
            <p>Private Seed is open only to whitelisted investors, at the lowest price these shares will have. Choose a project below, pick your blocks and add them to your cart.</p>
          </div>
        </Container>
        <HowItWorks split />
        <Compare />
        <Products />
      </LandingData>
      <MotionEffects />
    </section>
  );
}
