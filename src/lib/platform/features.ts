/**
 * Server-side release flags. Read only in server code (layouts, pages, route
 * handlers, the BFF); client components receive the result via PlatformProvider.
 *
 * INVESTMENT_PORTAL_ENABLED=true turns on the Investment Portal investor
 * features that need the portal backend release: the /invest/referrals page,
 * its account-menu item, the checkout referral-code line, the BFF referral
 * routes and the KYC notice for sessions that do not say KYC is required.
 * Anything else (unset, "false", "1") leaves production exactly as before.
 */
export function investmentPortalEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.INVESTMENT_PORTAL_ENABLED === "true";
}
