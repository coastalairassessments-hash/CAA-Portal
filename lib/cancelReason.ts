// Why a client cancelled. One list, used by the cancel screens, the server action and Home.
export const CANCEL_REASONS = [
  { key: "no_time", label: "No date or time that works for me" },
  { key: "price", label: "The price" },
  { key: "other_provider", label: "I went with someone else" },
  { key: "changed_mind", label: "I no longer need it" },
  { key: "other", label: "Something else" },
  { key: "declined_to_say", label: "I'd rather not say" },
] as const;

export type CancelReason = (typeof CANCEL_REASONS)[number]["key"];

export const cancelReasonLabel = (k: string | null | undefined): string =>
  CANCEL_REASONS.find((r) => r.key === k)?.label ?? "No reason given";

// Read from the cancel form. A missing or unknown reason is stored as none; it never blocks a cancel.
export function parseCancelReason(form: FormData): { reason: CancelReason | null; note: string | null } {
  const raw = String(form.get("reason") ?? "");
  const reason = CANCEL_REASONS.find((r) => r.key === raw)?.key ?? null;
  const note = String(form.get("reason_note") ?? "").trim().slice(0, 300);
  return { reason, note: reason && note ? note : null };
}
