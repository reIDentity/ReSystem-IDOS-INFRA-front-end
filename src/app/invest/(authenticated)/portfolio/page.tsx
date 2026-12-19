import { InvestorPortfolio } from "@/components/invest/DashboardPages";
export default function Page() { return <InvestorPortfolio />; }

// Validate the backend session at request time on every protected navigation.
export const instant = false;
