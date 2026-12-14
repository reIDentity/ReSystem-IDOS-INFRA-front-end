"use client";

import { Compare } from "../Compare";
import { Hero } from "../Hero";
import { HomeProducts } from "../HomeProducts";
import { HowItWorks } from "../HowItWorks";
import { LandingData } from "../LandingData";
import { MotionEffects } from "../MotionEffects";
import { Products } from "../Products";

/** Step 2 of the site: the former home page, shown inside the signed-in investor's dashboard. */
export function DashboardLanding() {
  return (
    <section className="dashboard-landing" aria-label="Explore Exclusive Seed">
      <LandingData>
        <Hero />
        <HomeProducts />
        <Compare />
        <HowItWorks />
        <Products />
      </LandingData>
      <MotionEffects />
    </section>
  );
}
