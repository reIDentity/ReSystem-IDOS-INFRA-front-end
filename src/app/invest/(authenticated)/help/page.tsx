import { InvestorSupport } from "@/components/invest/ActivitySupport";
/** Support inside My dashboard (same tickets as the site's Support, dashboard header). */
export default async function Page({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) { const { ticket } = await searchParams; const selected = ticket && /^[a-zA-Z0-9_-]{1,100}$/.test(ticket) ? ticket : undefined; return <InvestorSupport key={selected || "default"} initialTicket={selected} page="help" />; }

// Validate the backend session at request time on every protected navigation.
export const instant = false;
