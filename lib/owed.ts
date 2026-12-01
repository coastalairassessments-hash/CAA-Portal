import { formatDateLabel, todayInNewYork } from "./dates";
import { REMINDER_DAYS } from "./invoiceReminder";
import { balanceCents, isOwed, type DashRow } from "./dashboard";
import { balanceText } from "./invoiceText";
import { smsLink } from "./confirm";

// Where a finished, unpaid job's invoice stands, in plain words for the Home list.
export type OwedInput = {
  left_at: string | null;
  final_invoiced_at?: string | null;
  final_viewed_at?: string | null;
  final_view_count?: number | null;
  invoice_reminders?: number | null;
  email_failed_at?: string | null;
};

export type InvoiceStatus = { key: "not_sent" | "email_failed" | "sent" | "opened"; text: string; tone: "red" | "amber" | "teal" };

const day = (iso: string) => todayInNewYork(new Date(iso));
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export function invoiceStatus(r: OwedInput, now: Date = new Date()): InvoiceStatus {
  const today = todayInNewYork(now);
  if (!r.final_invoiced_at) {
    const n = r.left_at ? daysBetween(day(r.left_at), today) : 0;
    return { key: "not_sent", text: n <= 0 ? "Not sent yet. Visit was today." : `Not sent yet. Visit was ${n} ${n === 1 ? "day" : "days"} ago.`, tone: "red" };
  }
  const sentDay = day(r.final_invoiced_at);
  const age = daysBetween(sentDay, today);
  const sent = `Sent ${formatDateLabel(sentDay)}${age > 0 ? `, ${age} ${age === 1 ? "day" : "days"} ago` : ""}`;
  const reminders = r.invoice_reminders ?? 0;
  const tail = reminders > 0 ? ` · ${reminders} of ${REMINDER_DAYS.length} reminders sent` : "";
  if (r.email_failed_at) return { key: "email_failed", text: `${sent}. The email did not go through. Text them the link.`, tone: "red" };
  if (r.final_viewed_at) {
    const n = r.final_view_count ?? 1;
    return { key: "opened", text: `${sent} · pay link opened ${formatDateLabel(day(r.final_viewed_at))}${n > 1 ? ` (${n} times)` : ""}, not paid${tail}`, tone: "amber" };
  }
  return { key: "sent", text: `${sent} · link not opened yet${tail}`, tone: age >= 3 ? "red" : "amber" };
}

export type OwedItem = {
  id: string;
  name: string;
  cents: number;
  status: InvoiceStatus;
  phone: string | null;
  sms: string | null; // tap-to-send text with the pay link, only once an invoice has gone out
};

// Everyone who owes you, worst first: not sent, then email failed, then oldest visit.
// `linkFor` makes the pay link from the job's token; the caller owns the site address.
export function owedList(rows: DashRow[], now: Date, linkFor: (token: string) => string): OwedItem[] {
  const rank = { not_sent: 0, email_failed: 1, sent: 2, opened: 3 } as const;
  return rows
    .filter(isOwed)
    .map((r) => {
      const status = invoiceStatus(r, now);
      const cents = balanceCents(r);
      const sms = r.final_invoiced_at && r.phone && r.public_token ? smsLink(r.phone, balanceText(r.name, cents, linkFor(r.public_token))) : null;
      return { id: r.id, name: r.name, cents, status, phone: r.phone ?? null, sms, left: r.left_at ?? "" };
    })
    .sort((a, b) => rank[a.status.key] - rank[b.status.key] || a.left.localeCompare(b.left))
    .map((x) => ({ id: x.id, name: x.name, cents: x.cents, status: x.status, phone: x.phone, sms: x.sms }));
}
