import { INSTASCOPE_BODY, INSTASCOPE_PRICE, INSTASCOPE_TITLE } from "@/lib/instascope";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Logo from "@/app/components/Logo";
import { bookingByToken, serviceDb } from "@/lib/bookingServer";
import { SETTLE_COLUMNS, settleDeposit } from "@/lib/settle";
import { CLIENT_STEPS, bookingView } from "@/lib/booking";
import { fullAddress, issueLabel } from "@/lib/labels";
import { depositCents, formatMoney } from "@/lib/pricing";
import { PREP_DO, PREP_DONT, PREP_INTRO } from "@/lib/prep";
import { LIVE_STEPS, liveState } from "@/lib/live";
import { todayInNewYork } from "@/lib/dates";
import { reportState } from "@/lib/report";
import { publicResources } from "@/lib/guides";
import { canLateMove, canMove, moveOptions } from "@/lib/reschedule";
import { cancelOutcome, lateMoveFeeCents, policyAllowsLateOptions } from "@/lib/cancel";
import { CANCEL_RULE_SHORT } from "@/lib/policy";
import { heldSlots } from "@/lib/availabilityServer";
import { nextBookableDates } from "@/lib/dates";
import { TIMES } from "@/lib/request";
import { formatDateLabel } from "@/lib/dates";
import { formatTime } from "@/lib/labels";
import { cancelMyBooking, rescheduleMyBooking } from "../actions";
import CancelReason from "./CancelReason";
import LiveRefresh from "./LiveRefresh";
import ClientPhotos from "./ClientPhotos";
import { isClientPhoto, MAX_CLIENT_PHOTOS } from "@/lib/fieldNotes";

export const metadata: Metadata = {
  title: "Your booking | Coastal Air Assessments",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Booking({ params, searchParams }: Props) {
  await connection();
  const { token } = await params;
  const q = await searchParams;
  let r = await bookingByToken(token);
  if (!r) notFound();
  // Paid? Book it now, so the client sees the result without waiting for the next check.
  if (r.status === "offered" && r.qb_deposit_invoice_id) {
    const db = serviceDb();
    const { data: full } = db ? await db.from("requests").select(SETTLE_COLUMNS).eq("id", r.id).maybeSingle() : { data: null };
    if (db && full && (await settleDeposit(db, full as never).catch(() => "waiting")) !== "waiting") {
      r = (await bookingByToken(token)) ?? r;
    }
  }
  const base = bookingView(r as never);
  const live = liveState(r as never, todayInNewYork());
  // On visit day the client can still cancel or reschedule until we are on the way.
  const v = live ? { ...base, headline: live.headline, detail: live.detail, canCancel: base.canCancel && live.step === 1 } : base;
  // Paying now: a book-and-pay hold, or an offer Cory sent that has its deposit invoice ready.
  const showPay = v.paying || (r.status === "offered" && r.booking_mode !== "instant" && !!r.qb_deposit_invoice_id);
  const first = String(r.name).trim().split(/\s+/)[0];
  let sentPhotos = 0;
  if (v.canCancel) {
    const db2 = serviceDb();
    const { data: ph } = db2 ? await db2.from("job_photos").select("path").eq("request_id", r.id).limit(200) : { data: [] };
    sentPhotos = (ph ?? []).filter((p) => isClientPhoto(p.path)).length;
  }
  const lateMovable = canLateMove(r as never);
  const moveFee = lateMoveFeeCents(r.policy_version);
  const movable = canMove(r as never) || lateMovable;
  const outcome =
    r.status === "confirmed" && r.confirmed_date && r.confirmed_time
      ? cancelOutcome(r.confirmed_date as string, String(r.confirmed_time).slice(0, 5), r.deposit_cents ?? depositCents(r.issue), r.policy_version)
      : null;
  const showLate = !!q.late && v.canCancel && !!outcome && outcome.window === "late" && policyAllowsLateOptions(r.policy_version);
  const moveSlots = movable
    ? moveOptions(
        nextBookableDates(new Date(), 40, 1),
        TIMES,
        await heldSlots(todayInNewYork()),
        { date: r.confirmed_date as string, time: String(r.confirmed_time).slice(0, 5), hours: Number(r.block_hours ?? 1) },
      ).slice(0, 60)
    : [];

  return (
    <>
      <h1>{v.headline}</h1>
      <p className="bk-lead">{v.detail}</p>
      {q.error === "taken" && <p className="error">That time was just taken. Please pick another.</p>}
      {q.error && q.error !== "taken" && <p className="error">That did not go through. Please call or text us.</p>}
      {q.moved && <p className="bk-lead">Done. Your visit moved. We emailed you the new time.</p>}

      {showLate && outcome && (
        <section className="bk-cancel" id="late">
          <h2>Your visit is within 24 hours</h2>
          <p>Would you like to reschedule instead?</p>
          {lateMovable && moveSlots.length > 0 ? (
            <form action={rescheduleMyBooking} className="field">
              <input type="hidden" name="token" value={token} />
              <p>{moveFee > 0 ? `Rescheduling within 24 hours has a ${formatMoney(moveFee)} fee for the time we held for you. Your deposit carries over, and the fee is added to your final invoice.` : "You can reschedule once, free. Your deposit carries over."}</p>
              <label htmlFor="late-slot">New time</label>
              <select id="late-slot" name="slot" required defaultValue="">
                <option value="" disabled>Choose a time</option>
                {moveSlots.map((s) => (
                  <option key={`${s.date}|${s.time}`} value={`${s.date}|${s.time}`}>{formatDateLabel(s.date)} at {formatTime(s.time)}</option>
                ))}
              </select>
              {moveFee > 0 && (
                <label className="check">
                  <input type="checkbox" name="accept" required /> I understand: {formatMoney(moveFee)} is added to my final invoice.
                </label>
              )}
              <button type="submit" className="btn">{moveFee > 0 ? `Reschedule and pay the ${formatMoney(moveFee)} fee` : "Reschedule for free"}</button>
            </form>
          ) : (
            <p>Rescheduling is not available online for this booking. Call or text <a href="tel:+15614000929">561-400-0929</a> if you want to talk it through.</p>
          )}
          <h3>Or cancel</h3>
          <p>
            Cancelling now has a {formatMoney(outcome.feeCents)} cancellation fee. We keep {formatMoney(outcome.feeCents)} of your{" "}
            {formatMoney(r.deposit_cents ?? depositCents(r.issue))} deposit and refund {formatMoney(outcome.refundCents)}.
          </p>
          <form action={cancelMyBooking}>
            <input type="hidden" name="token" value={token} />
            <CancelReason id="late" />
            <label className="check">
              <input type="checkbox" name="accept" required /> I understand: {formatMoney(outcome.feeCents)} is kept and {formatMoney(outcome.refundCents)} is refunded.
            </label>
            <button type="submit" className="btn btn-quiet">Cancel and pay the {formatMoney(outcome.feeCents)} fee</button>
          </form>
          <p><Link href={`/booking/${token}`}>Keep my booking</Link></p>
        </section>
      )}

      {(live || showPay) && <LiveRefresh every={live ? 30000 : 8000} />}

      {showPay && (
        <section className="bk-pay">
          {r.pay_url ? (
            <a className="btn" href={`/booking/${token}/pay`}>Pay {formatMoney(r.deposit_cents ?? depositCents(r.issue))} deposit</a>
          ) : (
            <p>We emailed you a secure link to pay the deposit. Open it and your booking confirms automatically.</p>
          )}
          <p className="bk-pay-note">Secure card payment. This page updates by itself once you pay.</p>
          <p className="bk-pay-note">{CANCEL_RULE_SHORT} <Link href="/policy">Full policy</Link>.</p>
        </section>
      )}
      {v.expired && (
        <section className="bk-pay">
          <Link className="btn" href="/request">Pick a time again</Link>
        </section>
      )}
      {live && (
        <ol className="bk-steps" aria-label="Visit progress">
          {LIVE_STEPS.map((label, i) => (
            <li key={label} className={i < live.step ? "is-done" : undefined}>
              <span>{i < live.step ? "✓" : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      )}

      {!live && v.step > 0 && (
        <ol className="bk-steps" aria-label="Progress">
          {CLIENT_STEPS.map((label, i) => (
            <li key={label} className={i < v.step ? "is-done" : undefined}>
              <span>{i < v.step ? "✓" : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      )}

      <dl className="bk-facts">
        <div><dt>For</dt><dd>{first}</dd></div>
        <div><dt>Service</dt><dd>{issueLabel(r.issue)}</dd></div>
        <div><dt>When</dt><dd>{v.when}</dd></div>
        <div><dt>Where</dt><dd>{fullAddress(r as never)}</dd></div>
      </dl>

      {reportState(r as never) === "ready" && (
        <section className="bk-pay">
          <h2>Your report</h2>
          <a className="btn" href={`/booking/${token}/report`}>Open your report (PDF)</a>
        </section>
      )}
      {reportState(r as never) === "locked" && (
        <section className="bk-prep">
          <h2>Your report</h2>
          <p>Your report is ready. It unlocks as soon as your invoice is paid. Questions? Call or text 561-400-0929.</p>
        </section>
      )}

      {v.canCancel && (
        <section className="bk-prep">
          <h2>{INSTASCOPE_TITLE}</h2>
          <p>{INSTASCOPE_BODY} {INSTASCOPE_PRICE}</p>
        </section>
      )}

      {v.canCancel && sentPhotos < MAX_CLIENT_PHOTOS && (
        <section className="bk-prep">
          <h2>Show us the problem</h2>
          <p>Photos of the stain, the damage or the area you are worried about help us arrive prepared. Optional, and only we see them.</p>
          <ClientPhotos token={token} sent={sentPhotos} />
        </section>
      )}

      {v.canCancel && (
        <section className="bk-prep">
          <h2>Before your visit</h2>
          <p>{PREP_INTRO}</p>
          <ul>{PREP_DO.map((l) => <li key={l}>{l}</li>)}</ul>
          <ul className="no">{PREP_DONT.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
      )}

      {v.canCancel && (
        <section className="bk-cancel">
          <h2>Need to cancel?</h2>
          <p>{v.cancelNote}</p>
          <form action={cancelMyBooking}>
            <input type="hidden" name="token" value={token} />
            <CancelReason id="plain" />
            <button type="submit" className="btn btn-quiet">Cancel this booking</button>
          </form>
        </section>
      )}

      {publicResources().length > 0 && (
        <section className="bk-help">
          <h2>Helpful guides</h2>
          <ul>
            {publicResources().map((g) => (
              <li key={g.href}><Link href={g.href}>{g.title}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="bk-help">
        <h2>Know someone who needs us?</h2>
        <p>Save us in your phone, so we are one tap away when a friend or neighbor asks. <a href="/coastal-air-assessments.vcf" download>Save our contact</a>.</p>
      </section>

      <section className="bk-help">
        <h2>Another property?</h2>
        <p><Link href={`/request?again=${token}`}>Book again</Link>. We already have your details, so you only add the address.</p>
      </section>

      {movable && moveSlots.length > 0 && (
        <section className="bk-prep">
          <h2>Pick a different time</h2>
          <p>{lateMovable ? (moveFee > 0 ? `Within 24 hours there is a ${formatMoney(moveFee)} fee, and your deposit carries over.` : "One free reschedule inside 24 hours, and your deposit carries over.") : "Free, and your deposit carries over."}</p>
          <form action={rescheduleMyBooking} className="field">
            <input type="hidden" name="token" value={token} />
            <label htmlFor="slot">New time</label>
            <select id="slot" name="slot" required defaultValue="">
              <option value="" disabled>Choose a time</option>
              {moveSlots.map((s) => (
                <option key={`${s.date}|${s.time}`} value={`${s.date}|${s.time}`}>{formatDateLabel(s.date)} at {formatTime(s.time)}</option>
              ))}
            </select>
            <button type="submit" className="btn">Move my visit</button>
          </form>
        </section>
      )}

      <section className="bk-help">
        <h2>Need a different time?</h2>
        <p>Call or text <a href="tel:+15614000929">561-400-0929</a>. Moving a visit more than 24 hours ahead is free. Within 24 hours there is a {formatMoney(moveFee || 25000)} fee to reschedule or cancel.</p>
      </section>

      <p className="bk-foot">
        <Link href="/policy">Booking and payment policy</Link>
      </p>
    </>
  );
}

export default function BookingPage(props: Props) {
  return (
    <>
      <header className="wrap site-header">
        <Logo />
      </header>
      <main className="wrap bk">
        <Suspense fallback={<p className="step-count">Loading...</p>}>
          <Booking {...props} />
        </Suspense>
      </main>
    </>
  );
}
