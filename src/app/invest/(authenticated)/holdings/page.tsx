import { MultichainWallet } from "@/components/invest/MultichainWallet";
/** My dashboard · Wallet: the same coins wallet as the site, inside the dashboard. */
export default function Page() { return <MultichainWallet page="holdings" />; }

// Validate the backend session at request time on every protected navigation.
export const instant = false;
