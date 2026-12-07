/** Product details and reasons to buy, verbatim from each project's "Product Details and Why Buy" document. */
export type WhyBuyPoint = { title: string; text: string };
export type ProjectWhyBuy = { tagline: string; details: WhyBuyPoint[]; reasons: WhyBuyPoint[] };

export const projectWhyBuy: Record<string, ProjectWhyBuy> = {
  // IDOS
  "d940abd9-257c-4776-9bd3-38cf07208476": {
    tagline: "Identity operating system",
    details: [
      { title: "Shared operating layer", text: "Connects identity, access, trust, and AI-powered services across the reSYSTEM ecosystem." },
      { title: "Multiple service modules", text: "Provides common infrastructure for reTEAM, reFINANCE, reCONCIERGE, and future reAI modules." },
      { title: "Connected ecosystem", text: "Links users, products, transactions, and services through one operating system." },
      { title: "Built to expand", text: "Supports an ecosystem spanning identity, finance, marketplaces, infrastructure, and investment." },
    ],
    reasons: [
      { title: "Broader ecosystem exposure", text: "Offers exposure across multiple products and growth engines within reSYSTEM." },
      { title: "Limited supply", text: "A fixed, limited supply underpins the scarcity proposition described in the product overview." },
      { title: "One ecosystem position", text: "Simplifies the proposition by bringing multiple businesses and services into one ecosystem thesis." },
      { title: "Future expansion potential", text: "Designed to extend its utility as reSYSTEM adds products, services, AI modules, and markets." },
    ],
  },
  // INFRA Global
  "ec716296-1b87-4df7-aa87-8e645ceffbee": {
    tagline: "Settlement infrastructure",
    details: [
      { title: "Fully collateralized settlement", text: "Enables native stablecoins pegged 1:1 to fiat currencies, commodities, or reference assets, backed by approved collateral." },
      { title: "Fixed fees and instant finality", text: "Uses transaction fees fixed per deployment and denominated in the native settlement unit, with instant settlement finality." },
      { title: "EVM-compatible infrastructure", text: "Supports Solidity smart contracts, standard Ethereum development tools, and connections to existing cross-chain bridges." },
      { title: "Custom stablecoin issuance", text: "Lets organizations launch branded stablecoins backed 1:1 by the native settlement unit, with configurable fees and rewards." },
    ],
    reasons: [
      { title: "Predictable operating costs", text: "Fixed transaction fees help businesses budget payment and settlement expenses." },
      { title: "Currency-native payments", text: "Settlement units tied to a chosen currency or reference asset support familiar pricing and accounting." },
      { title: "Transparent value flows", text: "On-chain visibility into reserves, transactions, and fee flows supports audit and reporting needs." },
      { title: "Flexible business applications", text: "Supports payments, asset tokenization, marketplaces, loyalty programs, and automated revenue sharing." },
    ],
  },
};

export function whyBuyFor(projectId: string | undefined): ProjectWhyBuy | null {
  return projectId ? projectWhyBuy[projectId.toLowerCase()] ?? null : null;
}
