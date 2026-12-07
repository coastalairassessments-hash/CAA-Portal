import { payStatusLine } from "@/lib/payStatus";
import Link from "next/link";
import { canRefundNow, refundInstructions, stripeSearchUrl } from "@/lib/refundHelp";
import { Suspense } from "react";
import Charges from "./Charges";
import FieldNotes from "./FieldNotes";
import ReportBox from "./ReportBox";
import OfflineStamp from "../OfflineStamp";
import ReferralBox from "./ReferralBox";
import { formatPhone, formatStamp, formatTime, fullAddress, jobLabel, sizeLabel } from "@/lib/labels";
import { formatDateLabel } from "@/lib/dates";
import { mapsLink } from "@/lib/admin";
import { confirmText, movedText, offerText, smsLink } from "@/lib/confirm";
import { GOOGLE_REVIEW_URL, depositReminderText, reviewText } from "@/lib/quicktexts";
import { feedbackUrl, RATING_LABELS } from "@/lib/feedback";
import { SITE_URL_FALLBACK } from "@/lib/notify";
import { MAX_SUMMARY } from "@/lib/visitSummary";
import { depositCents, firstHourCents, formatMoney } from "@/lib/pricing";
import { googleCalendarLink } from "@/lib/calendar";
import { canDeleteJob, canMoveJob } from "@/lib/ownerEdit";
import { cancelBooking, cancelJob, clearEmailFailed, declineRequest, deleteRequest, markDepositReceived, moveJob, markRefunded, refundNow, saveAddress, sendVisitSummary } from "../actions";
import { hoursUntil } from "@/lib/cancel";
import { STAGES, stageDone } from "@/lib/stage";
import { clientTypeLabel, intakeLines } from "@/lib/intake";
import ConfirmForm from "./ConfirmForm";
import { driveZone, type Zoned } from "@/lib/driveTime";
import Drawers from "./Drawers";
import { todayInNewYork } from "@/lib/dates";
import Invoice from "./Invoice";

type Query = Record<string, string | string[] | undefined>;
// The job as it comes from the database.
type Job = {
  id: string; issue: string; status: string; name: string; address: string;
  city: string | null; zip: string | null; phone: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};

const statusLabel = (s: string) =>
  s === "new" ? "New" : s === "offered" ? "Deposit waiting" : s === "confirmed" ? "Booked" : s === "cancelled" ? "Cancelled" : s === "declined" ? "Declined" : s;

export default function JobView({ r, query, booked = [] }: { r: Job; query: Query; booked?: Zoned[] }) {
  const contractor = r.source === "contractor";
  const slot = r.confirmed_date
    ? { date: r.confirmed_date as string, time: r.confirmed_time as string, hours: r.block_hours as number }
    : null;
  const booking = r.status === "confirmed" ? slot : null;
  const offer = r.status === "offered" ? slot : null;
  const deposit = (r.deposit_cents as number | null) ?? depositCents(r.issue);
  const open = r.status !== "declined" && r.status !== "cancelled";
  // Visit day or later, and not paid: one panel finishes the visit and puts the final bill together and sends it.
  const underway = !!(r.en_route_at || r.arrived_at || r.left_at) || (!!r.confirmed_date && r.confirmed_date <= todayInNewYork());
  const invoicing = r.status === "confirmed" && !r.final_paid_at && underway;
  const emailNote = query.email;
  const cr = { ...r, phone: r.phone ?? "", city: r.city ?? "", zip: r.zip ?? "" }; // client rows always have a phone; contractor rows never reach the text buttons

  const approve = !contractor && open && (
    <section className="adm-panel tint" id="approve">
      <h2>{booking ? "Change the booking" : offer ? "Change the offer" : "Approve"}</h2>
      <ConfirmForm
        id={r.id}
        defaultDate={slot?.date ?? r.preferred_date}
        defaultTime={slot?.time ?? r.preferred_time}
        zone={driveZone(r.zip)}
        booked={booked}
        label={booking ? "Update and email client" : offer ? "Resend offer" : "Approve and send deposit offer"}
      />
      {!booking && (
        <form action={declineRequest}>
          <input type="hidden" name="id" value={r.id} />
          <button className="adm-quiet" type="submit">Decline and email client</button>
        </form>
      )}
    </section>
  );

  return (
    <>
      <Link className="adm-back" href="/admin/today">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        Back to Today
      </Link>
      <div className="adm-chips" style={{ margin: "4px 0 8px" }}>
        <span className={`adm-chip${contractor ? "" : " solid"}`}>{contractor ? "Contractor" : clientTypeLabel(r.client_type ?? "homeowner")}</span>
        <span className={`adm-pill${r.status === "confirmed" ? " solid" : ""}`}>{statusLabel(r.status)}</span>
        {payStatusLine(r, !!contractor) && <span className={`adm-pill${r.final_paid_at ? " solid" : ""}`}>{payStatusLine(r, !!contractor)}</span>}
        {r.area === "outside" && <span className="adm-chip warn">Outside area</span>}
      </div>

      {emailNote === "sent" && <p className="adm-note">Email sent to the client.</p>}
      {emailNote === "failed" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>
          The email to the client could not be sent. Use the text button, or contact them yourself.
        </p>
      )}
      {r.email_failed_at && emailNote !== "failed" && (
        <form action={clearEmailFailed} className="adm-err" style={{ marginBottom: 14 }}>
          <input type="hidden" name="id" value={r.id} />
          <p>An email to this client did not go out. Call or text them to make sure they have their details.</p>
          <button className="adm-btn" type="submit">I handled it</button>
        </form>
      )}
      {query.error === "taken" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>
          Another paid job already holds that time, so this deposit could not be booked. Change this client&apos;s time below, then mark it again.
        </p>
      )}
      {query.error === "check" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>Check the numbers and dates, then save again.</p>
      )}
      {query.error === "qbconnect" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>QuickBooks is not connected. Connect it on the More screen.</p>
      )}
      {query.error === "charge" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>{typeof query.why === "string" ? query.why.slice(0, 160) : "That charge did not save."}</p>
      )}
      {query.error === "moveclash" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>That time overlaps another booked job. Pick a different time.</p>
      )}
      {query.saved === "moved" && (
        <div style={{ marginBottom: 14 }}>
          <p className="adm-ok">Moved. The client has not been told yet.</p>
          {booking && r.phone ? (
            <a className="adm-btn primary wide" href={smsLink(String(r.phone), movedText(String(r.name), formatDateLabel(booking.date), formatTime(booking.time)))}>
              Text {String(r.name).trim().split(/\s+/)[0]} the new time
            </a>
          ) : null}
        </div>
      )}
      {query.error === "nodelete" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>This job has money or a visit on it, so it cannot be deleted. Cancel it instead.</p>
      )}
      {query.error === "stripe" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>The card link could not be made. Nothing was sent. Open More, tap Test deposit payments, then try again.</p>
      )}
      {query.closed && <p className="adm-ok" style={{ marginBottom: 14 }}>Job saved and closed. Check the invoice below and send it.</p>}
      {query.error === "nobalance" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>Nothing is owed on this job, so there is no balance to send. If the deposit is more than the charges, the Money section shows the refund due.</p>
      )}
      {query.error === "noemail" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>This contractor has no email on file, so the invoice was not sent. Add their email on the contractor record, then send it again.</p>
      )}
      {query.error === "qb" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>QuickBooks did not accept the invoice. Nothing was sent. Try again.</p>
      )}
      {query.error === "time" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>{typeof query.why === "string" ? query.why.slice(0, 160) : "Check the times and try again."}</p>
      )}
      {query.error === "timeinvoiced" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>The final invoice is already sent, so the times are locked.</p>
      )}
      {query.saved === "paid" && <p className="adm-ok" style={{ marginBottom: 14 }}>Marked paid. Any open card link was closed, and the report is released.</p>}
      {query.saved === "address" && <p className="adm-ok" style={{ marginBottom: 14 }}>Address saved.</p>}
      {query.saved === "unpaid" && <p className="adm-ok" style={{ marginBottom: 14 }}>Moved back to unpaid.</p>}
      {query.saved === "invoice" && (
        <p className="adm-ok" style={{ marginBottom: 14 }}>Emailed. Now tap Text the pay link.</p>
      )}
      {query.saved === "invoice-unsent" && (
        <p className="adm-err" style={{ marginBottom: 14 }}>The payment link is ready, but the email could not be sent. Text or call the client and give them the link from their booking page.</p>
      )}
      {query.error && !["taken", "check", "qb", "qbconnect", "time", "timeinvoiced", "stripe", "nobalance", "noemail", "nodelete", "charge", "refund", "moveclash"].includes(String(query.error)) && (
        <p className="adm-err" style={{ marginBottom: 14 }}>Something did not save. Try again.</p>
      )}

      <h1 className="adm-title sm" style={{ marginTop: 0 }}>{r.name}</h1>
      <div className="adm-info">
        <div>
          {jobLabel(r)}
          {r.size_band ? ` · ${sizeLabel(r.size_band)}` : ""}
          {booking ? ` · ${formatDateLabel(booking.date)} at ${formatTime(booking.time)} · about ${booking.hours} ${booking.hours === 1 ? "hr" : "hrs"}` : ""}
        </div>
        <div>{fullAddress(r)}</div>
        <details>
          <summary className="adm-link">Edit address</summary>
            <form action={saveAddress} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="hidden" name="id" value={r.id} />
              <input name="address" type="text" defaultValue={r.address ?? ""} aria-label="Job address" placeholder="Street" required maxLength={200} />
              <div className="adm-row">
                <input name="city" type="text" defaultValue={r.city ?? ""} aria-label="City" placeholder="City" maxLength={100} />
                <input name="zip" type="text" inputMode="numeric" defaultValue={r.zip ?? ""} aria-label="ZIP code" placeholder="ZIP" maxLength={10} />
              </div>
              <button className="adm-btn wide" type="submit">Save address</button>
            </form>
        </details>
        {!slot && !contractor && <div className="m">Asked for {formatDateLabel(r.preferred_date)} at {formatTime(r.preferred_time)}</div>}
      </div>

      <div className="adm-actions three lg">
        <a className="adm-btn primary" href={mapsLink(r)}>Navigate</a>
        {r.phone ? <a className="adm-btn" href={`tel:${r.phone}`}>Call</a> : <span className="adm-btn off" aria-disabled="true">Call</span>}
        {r.phone && r.text_consent ? (
          <a className="adm-btn" href={`sms:${r.phone}`}>Text</a>
        ) : (
          <span className="adm-btn off" aria-disabled="true">Text</span>
        )}
      </div>

      {stageDone(r as never) > 0 && (
        <ol className="adm-progress" aria-label="Job progress">
          {STAGES.map((label, i) => (
            <li key={label} className={i < stageDone(r as never) ? "is-done" : undefined}>
              <span>{i < stageDone(r as never) ? "\u2713" : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      )}

      {invoicing && (
        <Invoice
          r={r as never}
          contractor={contractor}
          chargesSlot={
            <Suspense fallback={null}>
              <Charges id={r.id} locked={false} open={true} back="invoice" />
            </Suspense>
          }
        />
      )}

      {r.status === "new" && approve}

      {offer && (
        <>
          <section className="adm-panel line">
            <h2>Deposit</h2>
            <p className="adm-muted" style={{ marginTop: -4 }}>
              {formatDateLabel(offer.date)} at {formatTime(offer.time)}. Not held until the deposit is received. First deposit marked paid wins.
            </p>
            <div className="adm-row2"><span>First hour</span><span>{formatMoney(firstHourCents(r.issue))}</span></div>
            <div className="adm-row2"><span>75% deposit</span><strong>{formatMoney(deposit)}</strong></div>
            <div className="adm-muted">Balance and any extras go on the final invoice.</div>
            <form action={markDepositReceived}>
              <input type="hidden" name="id" value={r.id} />
              <button className="adm-btn primary wide" type="submit">Mark deposit received</button>
            </form>
          </section>
          {r.text_consent && (
            <>
              <a className="adm-btn wide" href={smsLink(cr.phone, offerText(cr, offer, deposit))}>Text client the offer</a>
              <a
                className="adm-btn wide"
                href={smsLink(cr.phone, depositReminderText(cr, `${formatDateLabel(offer.date)} at ${formatTime(offer.time)}`, formatMoney(deposit)))}
              >
                Text a deposit reminder
              </a>
            </>
          )}
          {approve}
        </>
      )}

      {r.status === "cancelled" && r.cancel_refund && (
        <section className="adm-panel line">
          <h2>{r.refunded_at ? "Deposit refunded" : "Refund due"}</h2>
          <p className="adm-line">
            {r.refunded_at
              ? `Refunded ${typeof r.cancel_refund_cents === "number" ? formatMoney(r.cancel_refund_cents) : ""} ${formatStamp(r.refunded_at)}.`.replace("  "," ")
              : refundInstructions({
                  depositLabel: formatMoney(deposit),
                  refundLabel: typeof r.cancel_refund_cents === "number" ? formatMoney(r.cancel_refund_cents) : null,
                  feeLabel: r.cancel_fee_cents ? formatMoney(r.cancel_fee_cents) : null,
                  email: r.email,
                  paidLabel: r.deposit_paid_at ? formatStamp(r.deposit_paid_at) : null,
                })}
          </p>
          {query.error === "refund" && (
            <p className="adm-err">The refund did not go through. Nothing was refunded. Refund it in Stripe, then tap Mark refunded.{query.why ? ` Stripe said: ${query.why}` : ""}</p>
          )}
          {canRefundNow(r as never) && (
            <form action={refundNow}>
              <input type="hidden" name="id" value={r.id} />
              <button className="adm-btn primary wide" type="submit">Refund {formatMoney(Number(r.cancel_refund_cents))} to their card</button>
            </form>
          )}
          {!r.refunded_at && (!canRefundNow(r as never) || query.error === "refund") && (
            <a className="adm-btn wide" href={stripeSearchUrl(r.email)} target="_blank" rel="noopener noreferrer">Find the payment in Stripe</a>
          )}
          {!r.refunded_at && (!canRefundNow(r as never) || query.error === "refund") && (
            <form action={markRefunded}>
              <input type="hidden" name="id" value={r.id} />
              <button className="adm-btn primary wide" type="submit">Mark refunded</button>
            </form>
          )}
        </section>
      )}

      {!contractor && r.source === "client" && r.left_at && r.status === "confirmed" && (
        <section className="adm-panel line" id="summary">
          <h2>{r.visit_summary_sent_at ? "What we found: sent" : "Tell the client what we found"}</h2>
          <p className="adm-muted">
            {r.visit_summary_sent_at
              ? `Emailed ${formatStamp(r.visit_summary_sent_at)}. You can send an update.`
              : "A few plain sentences, sent the same day. Anxious clients call less when they hear from you first."}
          </p>
          <form action={sendVisitSummary}>
            <input type="hidden" name="id" value={r.id} />
            <textarea name="note" rows={5} maxLength={MAX_SUMMARY} required defaultValue={r.visit_summary ?? ""} className="adm-input" style={{ width: "100%" }} />
            <button className="adm-btn primary wide" type="submit">{r.visit_summary_sent_at ? "Send update" : "Email the client"}</button>
          </form>
        </section>
      )}

      {typeof r.feedback_rating === "number" && (
        <section className="adm-panel line">
          <h2>Client feedback: {r.feedback_rating} of 5, {RATING_LABELS[r.feedback_rating]}</h2>
          {r.feedback_note && <p className="adm-line">{r.feedback_note}</p>}
          {r.feedback_rating <= 3 && <p className="adm-muted">Kept private. Worth a call to make it right.</p>}
        </section>
      )}

      {!contractor && r.final_paid_at && r.text_consent && GOOGLE_REVIEW_URL && (
        <a className="adm-btn wide" href={smsLink(cr.phone, reviewText(cr, GOOGLE_REVIEW_URL, feedbackUrl({ public_token: r.public_token as string | null }, process.env.SITE_URL?.trim() || SITE_URL_FALLBACK)))}>Text a review request</a>
      )}

      <h2 className="adm-sub">Details</h2>
      <div className="adm-details">
        {booking && (
          <details className="adm-group">
            <summary>Schedule <span className="v">Calendar, confirmation</span></summary>

          <section className="adm-panel tint">
            <div className="adm-muted">Booked</div>
            <div className="adm-big">{formatDateLabel(booking.date)} at {formatTime(booking.time)}</div>
            <div>About {booking.hours} {booking.hours === 1 ? "hour" : "hours"} · {fullAddress(r)}</div>
            <div className="adm-muted">
              {contractor ? "No deposit. Invoice after the job." : `Deposit received${r.deposit_paid_at ? ` ${formatStamp(r.deposit_paid_at)}` : ""}.`}
            </div>
          </section>
          {canMoveJob(r as never) && (
            <form action={moveJob} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="hidden" name="id" value={r.id} />
              <div className="adm-row">
                <input name="date" type="date" defaultValue={booking.date} required aria-label="New date" />
                <input name="time" type="time" step={900} defaultValue={booking.time.slice(0, 5)} required aria-label="New time" />
              </div>
              <button className="adm-btn wide" type="submit">Move to this day and time</button>
            </form>
          )}
          <a className="adm-btn outline wide" href={googleCalendarLink({ ...r, notes: r.notes ?? "" }, booking)} target="_blank" rel="noreferrer">
            Add to Google Calendar
          </a>
          {contractor ? null : r.text_consent ? (
            <a className="adm-btn wide" href={smsLink(cr.phone, confirmText(cr, booking))}>Text client the confirmation</a>
          ) : (
            <p className="adm-muted">This client did not opt in to texts. Email or call instead.</p>
          )}
          </details>
        )}
        <details className="adm-group">
          <summary>Contact <span className="v">Phone, email, terms</span></summary>
          <div className="adm-info">
            {!contractor && (
              <div>
                {formatPhone(cr.phone)}{r.text_consent ? " · ok to text" : " · no texting"}
                {r.email ? <> · <a href={`mailto:${r.email}`}>{r.email}</a></> : null}
              </div>
            )}
            {!contractor && intakeLines({ client_type: r.client_type, property_type: r.property_type, company: r.company, intake: r.intake }).map(([k, v]) => (
              <div key={k}><span className="adm-muted">{k}:</span> {v}</div>
            ))}
            {r.notes && <div>Notes: {r.notes}</div>}
            {!contractor && (
              <div className="m">
                {r.terms_accepted_at
                  ? `Terms agreed (${r.terms_version}) on ${formatStamp(r.terms_accepted_at)}`
                  : "No terms agreement on file (earlier request)"}
              </div>
            )}
          </div>
        </details>
        <Drawers
          r={r}
          saved={typeof query.saved === "string" ? query.saved : undefined}
          chargesSlot={
            invoicing ? undefined : (
              <Suspense fallback={null}>
                <Charges id={r.id} locked={!!r.final_paid_at} open={query.saved === "charges"} />
              </Suspense>
            )
          }
        />
        <Suspense fallback={null}>
          <FieldNotes id={r.id} open={query.saved === "field"} />
        </Suspense>
        {canDeleteJob(r as never) && (
          <details className="adm-group">
            <summary>Delete this request</summary>
            <p className="adm-muted">Removes it for good. The client is not emailed, and any open payment page is closed.</p>
            <form action={deleteRequest}>
              <input type="hidden" name="id" value={r.id} />
              <button className="adm-btn danger wide" type="submit">Yes, delete it for good</button>
            </form>
          </details>
        )}
        <Suspense fallback={null}>
          <ReferralBox id={r.id} code={typeof r.referral_code === "string" ? r.referral_code : null} paid={!!r.final_paid_at} thanked={!!r.referral_thanked_at} />
        </Suspense>
        {r.status === "confirmed" && (
          <Suspense fallback={null}>
            <ReportBox r={r as never} flag={typeof query.report === "string" ? query.report : undefined} />
          </Suspense>
        )}
      </div>

      {booking && approve}

      {!contractor && slot && (r.status === "offered" || r.status === "confirmed") && (
        <section className="adm-panel line" id="cancel">
          <h2>Cancel booking</h2>
          <p className="adm-muted">
            {r.status === "offered"
              ? "No deposit received yet, so nothing to refund."
              : "When you cancel, the client gets a full refund of the deposit, whatever the time."}
          </p>
          <form action={cancelBooking}>
            <input type="hidden" name="id" value={r.id} />
            <button className="adm-btn wide" type="submit">Cancel and email client</button>
          </form>
        </section>
      )}

      {contractor && r.status === "confirmed" && (
        <form action={cancelJob} id="cancel">
          <input type="hidden" name="id" value={r.id} />
          <button className="adm-quiet" type="submit">Cancel this job</button>
        </form>
      )}

      {open && (
        <div className="adm-pinbar">
          {r.status === "new" && <a className="adm-btn primary" href="#approve">Approve</a>}
          {r.status === "confirmed" && !r.left_at && (
            <OfflineStamp
              id={r.id}
              which={r.arrived_at ? "left_at" : r.en_route_at ? "arrived_at" : "en_route_at"}
              label={r.arrived_at ? "Left" : r.en_route_at ? "Arrived" : "On my way"}
              className="adm-btn primary"
            />
          )}
          {invoicing && <a className={r.left_at ? "adm-btn primary" : "adm-btn"} href="#invoice">{r.left_at ? "Invoice" : "Finish"}</a>}
          {r.status === "confirmed" && r.left_at && r.final_paid_at && <span className="adm-btn off">Paid</span>}
          {(r.status === "offered" || r.status === "confirmed") && <a className="adm-btn danger" href="#cancel">Cancel</a>}
        </div>
      )}

      {r.status === "new" && <p className="adm-foot">The client gets an email with the day, time and deposit the moment you tap Approve.</p>}
    </>
  );
}
