import { InvestorReferrals } from "@/components/invest/Referrals";
export default function Page() {
  return <InvestorReferrals />;
}

// Validate the backend session at request time on every protected navigation.
export const instant = false;
