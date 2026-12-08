/** Product details and reasons to buy for each project (rewritten Dec 2026 for the simple project page). */
export type WhyBuyPoint = { title: string; text: string };
export type ProjectPitch = { headline: string; line: string; flow: string[]; points: WhyBuyPoint[]; chips?: { label: string; items: string[] }[] };
export type ProjectWhyBuy = { tagline: string; details: WhyBuyPoint[]; reasons: WhyBuyPoint[]; pitch?: ProjectPitch };

export const projectWhyBuy: Record<string, ProjectWhyBuy> = {
  // IDOS
  "d940abd9-257c-4776-9bd3-38cf07208476": {
    tagline: "Identity operating system",
    pitch: {
      headline: "Don't chase products. Own the infrastructure.",
      line: "Own a piece of every product powering the reSYSTEM ecosystem.",
      flow: ["Users", "Products", "Transactions", "Value", "IDOS"],
      points: [
        { title: "One position, the whole ecosystem", text: "Exposure across reID, reMarketplace, Fractionaire, INFRA Global, reAED and reInvest, and every product added later." },
        { title: "Products come and go. Infrastructure stays.", text: "Every product runs on IDOS for identity, access and trust, so its value does not depend on one product winning." },
        { title: "Value builds in one place", text: "More users bring more products and transactions, and that activity accumulates in IDOS." },
      ],
      chips: [{ label: "Powers", items: ["reID", "reMarketplace", "Fractionaire", "INFRA Global", "reAED", "reInvest"] }],
    },
    details: [
      { title: "One identity, every product", text: "A single reID sign-in opens investments, shopping, mining and every new product in the ecosystem." },
      { title: "Verified once", text: "KYC with Sumsub plus in-house review, reused everywhere instead of repeated for each service." },
      { title: "Merchant passport", text: "Businesses onboard through reCorporate, add Sign in with reID to their sites and accept crypto payments." },
      { title: "Built-in referral network", text: "QR-based sharing and an unlimited-level referral network with cashback grow the user base." },
    ],
    reasons: [
      { title: "Every product runs through it", text: "Each new user, merchant and service in the ecosystem signs in through IDOS." },
      { title: "Income from the whole ecosystem", text: "Product incomes start 20 February 2027 and continue for life, across all products, not one." },
      { title: "Limited supply", text: "A fixed number of shares, sold in phases, so early buyers hold a larger part." },
      { title: "More products coming", text: "Planned in-app chat and payments, cards and eSIM add new reasons to use reID." },
    ],
  },
  // INFRA Global
  "ec716296-1b87-4df7-aa87-8e645ceffbee": {
    tagline: "Settlement infrastructure",
    pitch: {
      headline: "The settlement layer for digital economies.",
      line: "Enterprise settlement is slow, expensive and fragmented. INFRA issues compliant stablecoins in any currency, with fixed and predictable fees.",
      flow: ["Deposit", "Mint", "Use", "Redeem"],
      points: [
        { title: "Enterprise digital economies", text: "Branded stablecoins and loyalty points with custom fee logic and reward pools." },
        { title: "Digital marketplaces", text: "Automated fee routing, on-chain revenue sharing and programmable commissions across platforms." },
        { title: "Incentive and referral networks", text: "Rewards paid from transaction fees, with no new tokens minted." },
      ],
      chips: [
        { label: "Currencies", items: ["USD", "EUR", "GBP", "AED", "SGD"] },
        { label: "Industries", items: ["Real estate", "Fintech", "Gaming", "E-commerce", "Airlines"] },
      ],
    },
    details: [
      { title: "Stablecoin network provider", text: "An EVM blockchain for currency-pegged stablecoins: reAED today, with reUSD, reEUR, reGBP and more possible." },
      { title: "Bridged to major chains", text: "Move value between INFRA, Ethereum, BNB Smart Chain and TRON through the cross-chain bridge." },
      { title: "Fees that share revenue", text: "A fee engine splits network fees across six pools, including a dividend pool for stakers." },
      { title: "Ready-made tools", text: "INFRA Wallet (browser and mobile), staking, a validator portal and white-label options for businesses." },
    ],
    reasons: [
      { title: "Earns from network activity", text: "Every payment and transfer on the network generates fees." },
      { title: "More currencies, more volume", text: "Each new pegged stablecoin brings new users and transactions to the same network." },
      { title: "Secured and governed", text: "Run by a validator set with multisig governance and on-chain visibility of every flow." },
      { title: "Income from 20 February 2027", text: "Product incomes start then and continue for life, growing with the full ecosystem." },
    ],
  },
};

export function whyBuyFor(projectId: string | undefined): ProjectWhyBuy | null {
  return projectId ? projectWhyBuy[projectId.toLowerCase()] ?? null : null;
}
