import type { ReactNode } from "react";
import { finalInvoice, minutesOnSite } from "@/lib/billing";
import { invoiceLines } from "@/lib/invoiceLines";
import { formatMoney } from "@/lib/pricing";
import { balanceLink } from "@/lib/finalPay";
import { balanceText } from "@/lib/invoiceText";
import { smsLink } from "@/lib/confirm";
import { isStripeId } from "@/lib/stripePay";
import { saveVisitTimes, sendFinalInvoice } from "../actions";

type Job = Record<string, unknown> & { id: string; issue: string };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const nyTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

// The one place a finished visit is closed and its final invoice is put together and sent: the times,
// the charges, the bill, and a single Send. Shown from visit day until the invoice is paid.
export default function Invoice({ r, chargesSlot, contractor, justSent = false }: { r: Job; chargesSlot: ReactNode; contractor: boolean; justSent?: boolean }) {
  const finished = !!r.left_at;
  const minutes = minutesOnSite(str(r.arrived_at) || null, str(r.left_at) || null);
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
  const to = contractor ? "the contractor" : str(r.email) || null;
  const due = Math.max(inv.balance, 0);
  const token = str(r.public_token);
  const phone = str(r.phone);
  return (
    <section className="adm-panel line" id="invoice">
      <h2>{finished ? "Final invoice" : "Finish the visit and invoice"}</h2>
      {lines.map((l) => (
        <div key={l.label} className="adm-row2">
          <span>{l.label}</span>
          <span>{l.minus ? "-" : ""}{formatMoney(l.cents)}</span>
        </div>
      ))}
      <div className="adm-row2"><strong>Balance due</strong><strong>{formatMoney(due)}</strong></div>
      {!finished && <p className="adm-muted">Extra time is added once you say when you left.</p>}
      {inv.balance < 0 && <p className="adm-muted">The deposit was more than the total, so there is nothing to collect.</p>}
      {chargesSlot}
      {finished ? (
        <>
          <p className="adm-muted">Wrong time on site? Fix it under Time on site below, and this bill updates.</p>
          <form action={sendFinalInvoice}>
            <input type="hidden" name="id" value={r.id} />
            <button className="adm-btn primary wide" type="submit" disabled={inv.balance <= 0}>
              {sent ? "Resend" : "Send"} invoice for {formatMoney(due)}
            </button>
          </form>
          {sent && !contractor && phone && token && (
            <a className={justSent ? "adm-btn primary wide" : "adm-btn wide"} href={smsLink(phone, balanceText(str(r.name), due, balanceLink(token, "")))}>Also text the pay link</a>
          )}
        </>
      ) : (
        <form action={saveVisitTimes} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="prefer_times" value="1" />
          <input type="hidden" name="trip_present" value="1" />
          <details className="adm-sub">
            <summary>Times and trip fee (change only if the visit ran different)</summary>
            <div className="adm-field">
              <label htmlFor="date">Visit date</label>
              <input id="date" name="date" type="date" defaultValue={str(r.confirmed_date)} />
            </div>
            <div className="adm-row">
              <div className="adm-field">
                <label htmlFor="arrive">Arrived</label>
                <input id="arrive" name="arrive" type="time" defaultValue={str(r.arrived_at) ? nyTime(str(r.arrived_at)) : str(r.confirmed_time).slice(0, 5)} />
              </div>
              <div className="adm-field">
                <label htmlFor="leave">Left (optional)</label>
                <input id="leave" name="leave" type="time" defaultValue="" />
              </div>
            </div>
            <div className="adm-field">
              <label htmlFor="hours">Hours on site (used when Left is blank)</label>
              <input id="hours" name="hours" inputMode="decimal" defaultValue={String(typeof r.block_hours === "number" ? r.block_hours : 1)} />
            </div>
            <label className="adm-line" style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
              <input type="checkbox" name="trip_only" defaultChecked={r.trip_only === true} />
              Not ready or no access: bill the trip fee instead of the full price
            </label>
          </details>
          <button className="adm-btn primary wide" type="submit" name="then" value="invoice">Finish and send the invoice</button>
          <button className="adm-btn wide" type="submit">Finish, send the invoice later</button>
        </form>
      )}
      <p className="adm-muted">{to ? `Goes to ${to}, with a link to pay by card.` : "This client has no email on file. Add one before sending."}</p>
    </section>
  );
}
