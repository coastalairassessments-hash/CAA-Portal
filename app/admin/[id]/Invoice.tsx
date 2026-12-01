import type { ReactNode } from "react";
import { finalInvoice, minutesOnSite } from "@/lib/billing";
import { invoiceLines } from "@/lib/invoiceLines";
import { formatMoney } from "@/lib/pricing";
import { isStripeId } from "@/lib/stripePay";
import { sendFinalInvoice } from "../actions";

type Job = Record<string, unknown> & { id: string; issue: string };

// The one place the final invoice is put together and sent: the bill, the charges to add to it,
// and a single Send. Shown once the visit is finished and until it is paid.
export default function Invoice({ r, chargesSlot, contractor }: { r: Job; chargesSlot: ReactNode; contractor: boolean }) {
  const minutes = minutesOnSite(typeof r.arrived_at === "string" ? r.arrived_at : null, typeof r.left_at === "string" ? r.left_at : null);
  const samples = typeof r.lab_samples === "number" ? r.lab_samples : 0;
  const inv = finalInvoice({
    issue: r.issue,
    minutes,
    samples: samples || null,
    extrasCents: typeof r.extras_cents === "number" ? r.extras_cents : 0,
    depositPaidCents: typeof r.deposit_cents === "number" ? r.deposit_cents : null,
    tripOnly: r.trip_only === true,
  });
  const lines = invoiceLines(inv, minutes, samples);
  const sent = isStripeId(typeof r.qb_invoice_id === "string" ? r.qb_invoice_id : null);
  const to = contractor ? "the contractor" : typeof r.email === "string" && r.email ? r.email : null;
  const due = Math.max(inv.balance, 0);
  return (
    <section className="adm-panel line" id="invoice">
      <h2>Final invoice</h2>
      {lines.map((l) => (
        <div key={l.label} className="adm-row2">
          <span>{l.label}</span>
          <span>{l.minus ? "-" : ""}{formatMoney(l.cents)}</span>
        </div>
      ))}
      <div className="adm-row2"><strong>Balance due</strong><strong>{formatMoney(due)}</strong></div>
      {inv.balance < 0 && <p className="adm-muted">The deposit was more than the total, so there is nothing to collect.</p>}
      {chargesSlot}
      <p className="adm-muted">Wrong time on site? Fix it under Time on site below, and this bill updates.</p>
      <form action={sendFinalInvoice}>
        <input type="hidden" name="id" value={r.id} />
        <button className="adm-btn primary wide" type="submit" disabled={inv.balance <= 0}>
          {sent ? "Resend" : "Send"} invoice for {formatMoney(due)}
        </button>
      </form>
      <p className="adm-muted">{to ? `Goes to ${to}, with a link to pay by card.` : "This client has no email on file. Add one before sending."}</p>
    </section>
  );
}
