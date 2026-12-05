"use client";
import { useRef, useState } from "react";
import type { ReferralCommission, ReferralCommissionPage, ReferralPerson, ReferralSummary } from "@/lib/platform/api.generated";
import { api } from "@/lib/platform/client";
import { formatShares, usdt } from "@/lib/platform/portal";
import { useActionFeedback } from "../ActionFeedback";
import { useResource } from "./PlatformProvider";
import { CopyButton, DataState, InvestorShell, Modal, Panel, Tag } from "./InvestorUI";
import "./MultichainWallet.css";

type Choice = "SHARES" | "CASH";
/** Referral share payouts are counted in 1/100 of a block. */
const SHARE_UNITS_PER_BLOCK = 100;
export const REFERRAL_RATES = "Direct referrals earn 30% of their purchase in shares or 15% in cash. Second-tier referrals earn 10% in shares or 5% in cash. You choose shares or cash for each commission. Commissions can be paid 14 days after the purchase is confirmed.";
export const NOT_ELIGIBLE = "Your referral link appears once your identity is verified in reID.";
const STATUS: Record<ReferralCommission["status"], { label: string; tone: string }> = {
  PENDING_CHOICE: { label: "Choose shares or cash", tone: "blue" },
  APPROVED: { label: "Approved", tone: "green" },
  PAID: { label: "Paid", tone: "green" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};
const CLAIM: Record<string, string> = { PENDING: "Cash payment pending", PROCESSED: "Cash payment sent", COMPLETED: "Cash paid", REJECTED: "Cash payment rejected" };
const day = (value: string | null) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleDateString() : "—");

/** What a choice is worth, before it is saved. */
export function choiceSummary(row: ReferralCommission, choice: Choice) {
  return choice === "SHARES" ? `${usdt(row.sharesValueUsdtMicros)} in shares (${row.sharesRateBps / 100}%)` : `${usdt(row.cashUsdtMicros)} in cash (${row.cashRateBps / 100}%)`;
}

/** The locked result of a saved choice. */
export function chosenSummary(row: ReferralCommission) {
  if (row.choice === "SHARES") return row.shareUnits && /^[0-9]+$/.test(row.shareUnits) ? `${formatShares(row.shareUnits, SHARE_UNITS_PER_BLOCK)} shares` : `${usdt(row.amountUsdtMicros)} in shares`;
  if (row.choice === "CASH") return `${usdt(row.amountUsdtMicros)} in cash`;
  return "—";
}

function People({ title, people, empty }: { title: string; people: ReferralPerson[]; empty: string }) {
  return (
    <Panel title={title}>
      {people.length ? (
        <div className="iv-table-scroll">
          <table className="iv-mcw-table">
            <thead><tr><th>Investor</th><th>Joined</th><th>Purchases referred</th></tr></thead>
            <tbody>
              {people.map((person, index) => (
                <tr key={`${person.name}-${index}`}><td>{person.name}</td><td>{day(person.joinedAt)}</td><td>{usdt(person.referredValueUsdtMicros)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="iv-empty">{empty}</p>}
    </Panel>
  );
}

function ChoiceDialog({ row, choice, onClose, onSaved }: { row: ReferralCommission; choice: Choice; onClose: () => void; onSaved: (saved: ReferralCommission) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef(false);
  const { notify } = useActionFeedback();
  async function confirm() {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await api<ReferralCommission>(`referral/commissions/${row.id}/choice`, { method: "POST", body: { choice } });
      notify(choice === "SHARES" ? "Saved. This commission will be paid in shares." : "Saved. This commission will be paid in cash.", { kind: "success" });
      onSaved(saved);
    } catch (e) {
      sent.current = false;
      setError(e instanceof Error ? e.message : "Your choice could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={choice === "SHARES" ? "Take shares" : "Take cash"} onClose={onClose}>
      <p>You will receive {choiceSummary(row, choice)} for this commission{row.projectTitle ? ` on ${row.projectTitle}` : ""}. This choice is final and cannot be changed.</p>
      {error ? <p className="iv-form-error" role="alert">{error}</p> : null}
      <div className="iv-form-actions">
        <button type="button" className="iv-button" onClick={onClose}>Cancel</button>
        <button type="button" className="iv-button iv-primary" disabled={busy} onClick={() => void confirm()}>{busy ? "Saving…" : choice === "SHARES" ? "Take shares" : "Take cash"}</button>
      </div>
    </Modal>
  );
}

export function InvestorReferrals() {
  const summary = useResource<ReferralSummary>("referral", 60000);
  const [cursor, setCursor] = useState<string | null>(null);
  const ledger = useResource<ReferralCommissionPage>(`referral/commissions${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, 60000);
  const [pending, setPending] = useState<{ row: ReferralCommission; choice: Choice } | null>(null);
  // A saved choice locks its row at once, before the ledger refresh returns.
  const [saved, setSaved] = useState<Record<string, ReferralCommission>>({});
  const data = summary.error ? undefined : summary.data;
  const rows = (ledger.error ? [] : ledger.data?.items ?? []).map((row) => (saved[row.id] && row.status === "PENDING_CHOICE" ? saved[row.id] : row));
  return (
    <InvestorShell page="referrals" title="Referrals" subtitle="Share your link and earn when the investors you refer buy shares">
      <DataState loading={summary.isLoading} error={summary.error} onRetry={() => void summary.mutate()} />
      {data ? (
        <Panel className="iv-mcw-summary">
          <p className="iv-eyebrow">YOUR REFERRAL LINK</p>
          {data.eligible && data.referralCode && data.referralLink ? (
            <>
              <strong>{data.referralCode}</strong>
              <p className="iv-mcw-address">{data.referralLink}</p>
              <div className="iv-action-row">
                <CopyButton value={data.referralCode} copiedMessage="Referral code copied to clipboard." label="code">Copy code</CopyButton>
                <CopyButton value={data.referralLink} copiedMessage="Referral link copied to clipboard." label="link">Copy link</CopyButton>
              </div>
            </>
          ) : <p>{NOT_ELIGIBLE}</p>}
          <p className="iv-muted">{REFERRAL_RATES}</p>
        </Panel>
      ) : null}
      {data ? (
        <>
          <People title="Direct referrals" people={data.direct} empty="No one has joined with your link yet." />
          <People title="Second tier" people={data.tier2} empty="No second-tier referrals yet." />
        </>
      ) : null}
      <Panel title="Commissions">
        <DataState loading={ledger.isLoading} error={ledger.error} onRetry={() => void ledger.mutate()} empty={Boolean(ledger.data && !ledger.error && rows.length === 0)}>No commissions yet.</DataState>
        {rows.length ? (
          <div className="iv-table-scroll">
            <table className="iv-mcw-table">
              <thead><tr><th>Date</th><th>Project</th><th>Level</th><th>Purchase</th><th>Status</th><th>Payout</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{day(row.createdAt)}</td>
                    <td>{row.projectTitle ?? "Project"}</td>
                    <td>{row.level === 1 ? "Direct" : "Second tier"}</td>
                    <td>{usdt(row.baseUsdtMicros)}</td>
                    <td><Tag tone={STATUS[row.status]?.tone ?? "neutral"}>{STATUS[row.status]?.label ?? row.status}</Tag>{row.status !== "CANCELLED" && row.status !== "PAID" ? <small className="iv-block-label">Payable after {day(row.payableAfter)}</small> : null}{row.cashClaimStatus ? <small className="iv-block-label">{CLAIM[row.cashClaimStatus] ?? row.cashClaimStatus}</small> : null}</td>
                    <td>
                      {row.status === "PENDING_CHOICE" ? (
                        <div className="iv-action-row">
                          <button type="button" className="iv-button iv-small" title={choiceSummary(row, "SHARES")} onClick={() => setPending({ row, choice: "SHARES" })}>Take shares</button>
                          <button type="button" className="iv-button iv-small" title={choiceSummary(row, "CASH")} onClick={() => setPending({ row, choice: "CASH" })}>Take cash</button>
                        </div>
                      ) : chosenSummary(row)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {ledger.data && !ledger.error && (cursor || ledger.data.nextCursor) ? (
          <div className="iv-action-row">
            {cursor ? <button type="button" className="iv-button" onClick={() => setCursor(null)}>First page</button> : null}
            {ledger.data.nextCursor ? <button type="button" className="iv-button iv-primary" onClick={() => setCursor(ledger.data!.nextCursor)}>Older commissions →</button> : null}
          </div>
        ) : null}
      </Panel>
      {pending ? (
        <ChoiceDialog
          row={pending.row}
          choice={pending.choice}
          onClose={() => setPending(null)}
          onSaved={(row) => {
            setSaved((current) => ({ ...current, [row.id]: row }));
            setPending(null);
            void ledger.mutate();
          }}
        />
      ) : null}
    </InvestorShell>
  );
}
