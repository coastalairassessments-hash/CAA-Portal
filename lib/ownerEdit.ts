import { isRealDate } from "./dates";

// What the owner may do to a job on the calendar. No availability or start-time rules apply: the owner decides.
type Deletable = { status: string; deposit_paid_at?: unknown; final_paid_at?: unknown; qb_invoice_id?: unknown; arrived_at?: unknown };

// A job with no money taken and no visit started can be removed for good, booked or not.
export const canDeleteJob = (r: Deletable): boolean =>
  !r.deposit_paid_at && !r.final_paid_at && (r.status !== "confirmed" || (!r.qb_invoice_id && !r.arrived_at));

// A booked job that has not been paid or started can move to any other day and time.
export const canMoveJob = (r: Deletable & { left_at?: unknown }): boolean =>
  r.status === "confirmed" && !r.final_paid_at && !r.arrived_at && !r.left_at;

export function parseMove(input: { date?: unknown; time?: unknown }): { ok: true; date: string; time: string } | { ok: false } {
  const date = String(input.date ?? "");
  const time = String(input.time ?? "");
  if (!isRealDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false };
  return { ok: true, date, time };
}
