"use server";
import { redirect } from "next/navigation";
import { bookingByToken, serviceDb, validToken } from "@/lib/bookingServer";
import { cancelOutcome, lateMoveFeeCents, policyAllowsLateOptions } from "@/lib/cancel";
import { depositCents } from "@/lib/pricing";
import { cancelEmail } from "@/lib/confirm";
import { sendEmail } from "@/lib/notify";
import { sendPush } from "@/lib/push";
import { SETTLE_COLUMNS, settleDeposit } from "@/lib/settle";
import { voidPayment } from "@/lib/payState";
import { formatDateLabel } from "@/lib/dates";
import { formatTime } from "@/lib/labels";
import { formatMoney } from "@/lib/pricing";
import { canLateMove, canMove, movedEmail } from "@/lib/reschedule";
import { MAX_CLIENT_PHOTOS, MAX_PHOTO_BYTES, clientPhotoPath, isClientPhoto } from "@/lib/fieldNotes";
import { heldSlots } from "@/lib/availabilityServer";
import { overlaps } from "@/lib/slots";
import { todayInNewYork } from "@/lib/dates";
import { validRating } from "@/lib/feedback";
import { parseCancelReason } from "@/lib/cancelReason";
import { canRefundNow } from "@/lib/refundHelp";
import { preserveLegacy, syncExtras } from "@/lib/chargeServer";
import { refundCheckout } from "@/lib/stripePay";

// A client cancels their own booking. Same rule as the policy: refund if more than 24 hours ahead.
export async function cancelMyBooking(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  if (!validToken(token)) redirect("/");
  let r = await bookingByToken(token);
  const db = serviceDb();
  if (!r || !db) redirect(`/booking/${token}`);
  // They may have just paid. Book that first, so a paid deposit is never lost by a cancel.
  if (r.status === "offered" && r.qb_deposit_invoice_id) {
    const { data: full } = await db.from("requests").select(SETTLE_COLUMNS).eq("id", r.id).maybeSingle();
    if (full) await settleDeposit(db, full as never).catch(() => "waiting");
    r = (await bookingByToken(token)) ?? r;
  }
  if (!["new", "offered", "confirmed"].includes(r.status) || r.left_at) redirect(`/booking/${token}`);
  // Once we are on the way or on site, a cancel is a phone call.
  if (r.en_route_at || r.arrived_at) redirect(`/booking/${token}?error=1`);

  const date = (r.confirmed_date ?? r.preferred_date) as string;
  const time = String(r.confirmed_time ?? r.preferred_time).slice(0, 5);
  const paid = r.status === "confirmed";
  const deposit = r.deposit_cents ?? depositCents(r.issue);
  const outcome = cancelOutcome(date, time, deposit, r.policy_version, new Date(), (r.late_reschedules ?? 0) * lateMoveFeeCents(r.policy_version));
  // Inside 24 hours under the current policy, they must first see the choice, and tick that they accept the fee.
  if (paid && outcome.window === "late" && policyAllowsLateOptions(r.policy_version) && form.get("accept") !== "on") {
    redirect(`/booking/${token}?late=1`);
  }
  const refund = paid ? outcome.refundCents > 0 : false;
  const now = new Date().toISOString();
  const why = parseCancelReason(form);

  const { error } = await db
    .from("requests")
    .update({
      status: "cancelled",
      cancelled_at: now,
      cancel_refund: paid ? refund : null,
      cancel_option: !paid ? "unpaid" : outcome.window === "free" ? "free" : "late_fee",
      cancel_hours_before: outcome.hoursBefore,
      cancel_fee_cents: paid ? outcome.feeCents : null,
      cancel_refund_cents: paid ? outcome.refundCents : null,
      cancel_policy_version: r.policy_version ?? null,
      cancel_confirmed_at: paid && outcome.window === "late" ? now : null,
      cancel_reason: why.reason,
      cancel_note: why.note,
    })
    .eq("id", r.id)
    .in("status", ["new", "offered", "confirmed"]);
  if (error) redirect(`/booking/${token}?error=1`);

  // Never paid: close the deposit invoice so it does not sit open in QuickBooks, and say nothing more.
  if (r.status === "offered" && r.qb_deposit_invoice_id) {
    await voidPayment(r.qb_deposit_invoice_id);
    if (r.booking_mode === "instant") redirect(`/booking/${token}`);
  }

  // The rules are fixed, so the refund is made here and now: nothing for Cory to do. If Stripe refuses, the
  // Refund due card on the job still has its one-tap button.
  let refunded = false;
  if (paid && canRefundNow({ status: "cancelled", cancel_refund: refund, cancel_refund_cents: outcome.refundCents, deposit_paid_at: r.deposit_paid_at, refunded_at: null, qb_deposit_invoice_id: r.qb_deposit_invoice_id })) {
    try {
      await refundCheckout(String(r.qb_deposit_invoice_id), outcome.refundCents, `refund-${r.id}`);
      await db.from("requests").update({ refunded_at: new Date().toISOString() }).eq("id", r.id);
      refunded = true;
    } catch (e) {
      console.error(`[auto-refund] ${r.id}: ${e instanceof Error ? e.message : e}`);
    }
  }

  const slot = { date, time, hours: Number(r.block_hours ?? 1) };
  const sent = await sendEmail({ to: r.email, ...cancelEmail(r as never, slot, refund, paid, paid ? { feeCents: outcome.feeCents, refundCents: outcome.refundCents } : undefined) });
  if (!sent.ok) console.error(`[client-cancel] email not sent: ${sent.reason}`);

  // Tell Cory. A phone alert first; email if no phone is set up.
  const what = `${r.name} cancelled ${formatDateLabel(date)} at ${formatTime(time)}${paid ? (refunded ? ` (refunded ${formatMoney(outcome.refundCents)} to their card${outcome.feeCents ? `, kept ${formatMoney(outcome.feeCents)}` : ""})` : outcome.window === "free" ? " (full refund due, tap to refund)" : ` (inside 24 hours: keep ${formatMoney(outcome.feeCents)}, refund ${formatMoney(outcome.refundCents)}, tap to refund)`) : ""}`;
  const phones = await sendPush({ title: "Booking cancelled", body: what, url: `/admin/${r.id}` });
  const to = process.env.ALERT_EMAIL?.trim();
  if (!phones && to) await sendEmail({ to, subject: "Booking cancelled", text: what });
  redirect(`/booking/${token}`);
}

// A client moves their own visit to another open time. Free, more than 24 hours ahead. The deposit carries over.
export async function rescheduleMyBooking(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  if (!validToken(token)) redirect("/");
  const r = await bookingByToken(token);
  const db = serviceDb();
  const late = !!r && !!db && !canMove(r as never) && canLateMove(r as never);
  if (!r || !db || !(canMove(r as never) || late)) redirect(`/booking/${token}`);
  const [date = "", time = ""] = String(form.get("slot") ?? "").split("|");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !["10:00", "12:30"].includes(time)) redirect(`/booking/${token}?error=1`);

  const hours = Number(r.block_hours ?? 1);
  const cur = { date: r.confirmed_date as string, time: String(r.confirmed_time).slice(0, 5), hours };
  const next = { date, time, hours };
  const others = (await heldSlots(todayInNewYork())).filter((h) => !(h.date === cur.date && h.time === cur.time));
  if (others.some((h) => overlaps(h, next))) redirect(`/booking/${token}?error=taken`);
  // From policy v4 a late move costs the fee: they must tick that they accept it, and it goes on their final bill.
  const moveFee = late ? lateMoveFeeCents(r.policy_version) : 0;
  if (moveFee > 0 && form.get("accept") !== "on") redirect(`/booking/${token}?late=1`);
  // The new time must itself be more than 24 hours out.
  if (!canMove({ ...r, confirmed_date: date, confirmed_time: time } as never)) redirect(`/booking/${token}?error=1`);

  let q = db
    .from("requests")
    .update({
      confirmed_date: date,
      confirmed_time: time,
      reminded_for: null,
      ...(late ? { late_reschedules: (r.late_reschedules ?? 0) + 1, late_reschedule_at: new Date().toISOString() } : {}),
    })
    .eq("id", r.id)
    .eq("status", "confirmed");
  // The one free late move is spent once, even if the button is pressed twice.
  if (late) q = q.eq("late_reschedules", r.late_reschedules ?? 0);
  const { data: moved, error } = await q.select("id");
  if (!error && late && (moved ?? []).length === 0) redirect(`/booking/${token}?error=1`);
  if (error) redirect(`/booking/${token}?error=${error.code === "23P01" ? "taken" : "1"}`);

  if (moveFee > 0) {
    await preserveLegacy(db, r.id);
    await db.from("job_charges").insert({ request_id: r.id, kind: "other", description: "Late reschedule fee (inside 24 hours)", qty: 1, unit_cents: moveFee });
    await syncExtras(db, r.id);
  }

  const sent = await sendEmail({ to: r.email, ...movedEmail(r as never, r.id, next) });
  if (!sent.ok) console.error(`[client-move] email not sent: ${sent.reason}`);
  const what = `${r.name} moved ${formatDateLabel(cur.date)} ${formatTime(cur.time)} to ${formatDateLabel(date)} ${formatTime(time)}`;
  const phones = await sendPush({ title: "Visit moved", body: what, url: `/admin/${r.id}` });
  const to = process.env.ALERT_EMAIL?.trim();
  if (!phones && to) await sendEmail({ to, subject: "Visit moved", text: what });
  redirect(`/booking/${token}?moved=1`);
}

// A client sends photos of the problem before the visit. Private: only Cory sees them.
export async function addClientPhoto(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const token = String(form.get("token") ?? "");
  const file = form.get("photo");
  const db = serviceDb();
  if (!validToken(token) || !db || !(file instanceof File)) return { ok: false };
  const r = await bookingByToken(token);
  if (!r || !["new", "offered", "confirmed"].includes(r.status) || r.left_at) return { ok: false };
  if (file.size === 0 || file.size > MAX_PHOTO_BYTES || file.type !== "image/jpeg") return { ok: false };
  const { data: have } = await db.from("job_photos").select("path").eq("request_id", r.id).limit(200);
  if ((have ?? []).filter((p) => isClientPhoto(p.path)).length >= MAX_CLIENT_PHOTOS) return { ok: false, error: "limit" };
  const path = clientPhotoPath(r.id);
  const up = await db.storage.from("job-photos").upload(path, file, { contentType: "image/jpeg", upsert: false });
  if (up.error) return { ok: false };
  const { error } = await db.from("job_photos").insert({ request_id: r.id, path });
  if (error) {
    await db.storage.from("job-photos").remove([path]);
    return { ok: false };
  }
  return { ok: true };
}

// The client rates their visit with one tap. Only the first rating counts, and only after the visit.
export async function rateVisit(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  if (!validToken(token)) redirect("/");
  const rating = Number(form.get("rating"));
  const r = await bookingByToken(token);
  const db = serviceDb();
  if (!r || !db || !validRating(rating) || !r.left_at) redirect(`/booking/${token}/feedback`);
  const { data: saved } = await db
    .from("requests")
    .update({ feedback_rating: rating, feedback_at: new Date().toISOString() })
    .eq("id", r.id)
    .is("feedback_rating", null)
    .select("id");
  // A low rating comes straight to Cory, privately, so he can make it right.
  if ((saved ?? []).length > 0 && rating <= 3) {
    const what = `${r.name} rated their visit ${rating} of 5. Worth a call.`;
    const phones = await sendPush({ title: "Low rating", body: what, url: `/admin/${r.id}` });
    const to = process.env.ALERT_EMAIL?.trim();
    if (!phones && to) await sendEmail({ to, subject: "Low rating", text: what });
  }
  redirect(`/booking/${token}/feedback`);
}

// A client who rated us low says what we could do better. Private; only Cory sees it.
export async function sendFeedbackNote(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  if (!validToken(token)) redirect("/");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  const r = await bookingByToken(token);
  const db = serviceDb();
  if (!r || !db || note.length < 2 || typeof r.feedback_rating !== "number" || r.feedback_rating > 3) redirect(`/booking/${token}/feedback`);
  await db.from("requests").update({ feedback_note: note }).eq("id", r.id).is("feedback_note", null);
  const what = `${r.name} left feedback after rating ${r.feedback_rating} of 5: ${note.slice(0, 200)}`;
  const phones = await sendPush({ title: "Client feedback", body: what, url: `/admin/${r.id}` });
  const to = process.env.ALERT_EMAIL?.trim();
  if (!phones && to) await sendEmail({ to, subject: "Client feedback", text: what });
  redirect(`/booking/${token}/feedback?thanks=1`);
}
