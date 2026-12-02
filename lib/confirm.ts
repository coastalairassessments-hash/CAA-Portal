import { CANCEL_RULE_SHORT, PRV_NOTICE } from "./policy";
import { INSTASCOPE_EMAIL_LINE } from "./instascope";
import { prepLines } from "./prep";
import { LATEST_START } from "./slots";
import { z } from "zod";
import { PHONE, SIGNOFF } from "./business";
import { bookingLine } from "./links";
import { formatDateLabel, isRealDate, todayInNewYork } from "./dates";
import { formatTime } from "./labels";
import { formatMoney } from "./pricing";

// What Cory enters on the confirm screen.
export function parseConfirm(input: unknown, now: Date = new Date()) {
  const today = todayInNewYork(now);
  return z
    .object({
      id: z.string().uuid("Missing request"),
      date: z
        .string()
        .refine(isRealDate, "Pick a valid date")
        .refine((v) => v >= today, "Pick a date that is not in the past"),
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a start time").refine((v) => v <= LATEST_START, "The latest start is 1:00 PM"),
      hours: z.coerce.number().int("Pick the hours").min(1, "Pick the hours").max(8, "Pick the hours"),
    })
    .safeParse(input);
}

export type ConfirmRow = {
  name: string;
  phone: string;
  address: string;
  city: string;
  zip: string;
  public_token?: string | null;
  issue?: string | null;
};
export type Booking = { date: string; time: string; hours: number };


const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const hoursWord = (h: number) => (h === 1 ? "1 hour" : `${h} hours`);

export function confirmEmail(row: ConfirmRow, b: Booking, siteUrl = "https://book.coastalairassessments.com") {
  const when = `${formatDateLabel(b.date)} at ${formatTime(b.time)}`;
  return {
    subject: `Your visit is confirmed: ${when}`,
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      "We received your deposit, and your Coastal Air Assessments visit is confirmed.",
      "",
      `When: ${when}`,
      `Where: ${row.address}, ${row.city} ${row.zip}`,
      `We have planned about ${hoursWord(b.hours)} on site. Every visit has a one-hour minimum.`,
      "If you would like to limit our time on site, reply to this email. The assessment will then cover the areas we can complete in that time.",
      "",
      "A calendar invite is attached. Tap it to add the visit to your calendar.",
      "",
      "What to expect:",
      "- We text or call when we are on our way.",
      "- We walk the building room by room, take instrument readings, and check for hidden moisture.",
      INSTASCOPE_EMAIL_LINE,
      "- We tell you what we are seeing as we go, and take samples only if they help answer your question.",
      "- Your written report follows within days. You pay the balance after the visit.",
      ...(row.issue === "post_remediation" ? ["", `Post-remediation verification: ${PRV_NOTICE}`] : []),
      "",
      ...prepLines(),
      "To cancel or reschedule, use your booking page below, or call or text " + PHONE + ". " + CANCEL_RULE_SHORT,
      "",
      ...bookingLine(row, siteUrl),
      `Terms you agreed to: ${siteUrl.replace(/\/+$/, "")}/terms`,
      `Booking and payment policy: ${siteUrl.replace(/\/+$/, "")}/policy`,
      "",
      ...SIGNOFF,
    ].join("\n"),
  };
}

const whenOf = (b: Booking) => `${formatDateLabel(b.date)} at ${formatTime(b.time)}`;

// Sent when Cory approves a request. The date is NOT held until the deposit arrives.
export function offerEmail(row: ConfirmRow, b: Booking, deposit: number, siteUrl = "https://book.coastalairassessments.com") {
  return {
    subject: `Your proposed visit: ${whenOf(b)}`,
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      "Thank you for your request. We can see you here:",
      "",
      `When: ${whenOf(b)}`,
      `Where: ${row.address}, ${row.city} ${row.zip}`,
      `We have planned about ${hoursWord(b.hours)} on site. Every visit has a one-hour minimum.`,
      "If you would like to limit our time on site, reply to this email. The assessment will then cover the areas we can complete in that time.",
      "",
      "How to lock it in:",
      `1. Pay the 75% deposit of ${formatMoney(deposit)}. Use the Pay deposit button on your booking page, linked below.`,
      "2. The date is held when the deposit is received. If two people ask for the same time, the first deposit holds it.",
      "3. You pay the balance after the visit. Your written report follows within days.",
      "",
      CANCEL_RULE_SHORT,
      `Need a different time? Reply to this email, or call or text ${PHONE}.`,
      "",
      ...bookingLine(row, siteUrl),
      `Terms you agreed to: ${siteUrl.replace(/\/+$/, "")}/terms`,
      `Booking and payment policy: ${siteUrl.replace(/\/+$/, "")}/policy`,
      "",
      ...SIGNOFF,
    ].join("\n"),
  };
}

// Sent to a client whose offered time was taken by an earlier deposit.
export function takenEmail(row: ConfirmRow, b: Booking) {
  return {
    subject: "That time is no longer available",
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      `Another client's deposit arrived first for ${whenOf(b)}, so that time is no longer available.`,
      "",
      "Nothing is lost on your side. If you paid a deposit, it is refunded in full.",
      "",
      `Reply to this email with another day that works, or call or text ${PHONE}, and we'll set it up.`,
      "",
      ...SIGNOFF,
    ].join("\n"),
  };
}

export function offerText(row: ConfirmRow, b: Booking, deposit: number): string {
  return `Hi ${firstName(row.name)}, this is Coastal Air Assessments. We can see you ${whenOf(b)} at ${row.address}. A 75% deposit (${formatMoney(deposit)}) holds the date. The invoice is coming by email.`;
}

// A client paid for a time that someone else had already booked. Their deposit is refunded in full.
export function takenPaidEmail(row: ConfirmRow, b: Booking) {
  return {
    subject: "Your deposit is being refunded",
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      `Sorry. Another booking for ${whenOf(b)} was completed a moment before yours, so that time is no longer available.`,
      "Your deposit is refunded in full. It can take a few business days to appear.",
      "",
      `To book another day, visit the booking page or call or text ${PHONE}.`,
      "",
      ...SIGNOFF,
    ].join("\n"),
  };
}

export function declineEmail(row: ConfirmRow) {
  return {
    subject: "About your assessment request",
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      "Thank you for reaching out to Coastal Air Assessments. We can't take this request as submitted.",
      "",
      "Nothing was charged. Reply to this email, or call or text " + PHONE + ", and we'll find a time or a better fit for you.",
      "",
      ...SIGNOFF,
    ].join("\n"),
  };
}

export function confirmText(row: ConfirmRow, b: Booking): string {
  return `Hi ${firstName(row.name)}, this is Coastal Air Assessments. You're confirmed for ${formatDateLabel(b.date)} at ${formatTime(b.time)} at ${row.address}. Plan on about ${hoursWord(b.hours)}. Thank you for the deposit.`;
}

// Opens the Messages app with the text already written. Cory taps send.
export function smsLink(phone: string, body: string): string {
  return `sms:${phone}&body=${encodeURIComponent(body)}`;
}

// One-tap texts from the Today screen. Cory taps send.
export function onMyWayText(row: { name: string }): string {
  return `Hi ${firstName(row.name)}, this is Coastal Air Assessments. I'm on my way.`;
}
export function runningLateText(row: { name: string }, minutes = 15): string {
  return `Hi ${firstName(row.name)}, this is Coastal Air Assessments. I'm running about ${minutes} minutes behind. Thank you for your patience.`;
}

// Sent when a booking is cancelled. Says plainly whether the deposit comes back.
export function cancelEmail(
  row: ConfirmRow,
  b: Booking,
  refund: boolean,
  paid: boolean,
  amounts?: { feeCents: number; refundCents: number },
) {
  const fee = amounts && amounts.feeCents > 0 ? amounts : null;
  const money = !paid
    ? ""
    : fee
      ? `Because this is within 24 hours of the visit, the booking policy you accepted applies a ${formatMoney(fee.feeCents)} cancellation fee. ${formatMoney(fee.refundCents)} of your deposit will be refunded. It can take a few business days to appear.`
      : refund
        ? "Your deposit will be refunded in full. It can take a few business days to appear."
        : "Because this is within 24 hours of the visit, the deposit is not refunded, as described in the booking policy.";
  return {
    subject: `Your visit is cancelled: ${whenOf(b)}`,
    text: [
      `Hi ${firstName(row.name)},`,
      "",
      `Your Coastal Air Assessments visit on ${whenOf(b)} is cancelled.`,
      money,
      "",
      `If you would like to book another day, reply to this email, or call or text ${PHONE}.`,
      "",
      ...SIGNOFF,
    ]
      .filter((l, i, a) => l !== "" || a[i - 1] !== "")
      .join("\n"),
  };
}

// A text for Cory to tap send after he moves a booked job, so the client hears it from him.
export function movedText(name: string, dateLabel: string, timeLabel: string): string {
  const first = name.trim().split(/\s+/)[0] || "there";
  return `Hi ${first}, it's Coastal Air Assessments. I need to move your visit to ${dateLabel} at ${timeLabel}. Please reply to confirm or call me if that doesn't work. Thank you!`;
}
