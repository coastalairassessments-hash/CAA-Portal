// Where a refund is made. Deposits and final balances are paid by card through Stripe, so the refund is made there.
export function stripeSearchUrl(email: string | null): string {
  return `https://dashboard.stripe.com/search?query=${encodeURIComponent(email ?? "")}`;
}

// What the Refund due card says to do, in plain words.
export function refundInstructions(a: {
  depositLabel: string;
  refundLabel: string | null;
  feeLabel: string | null;
  email: string | null;
  paidLabel: string | null;
}): string {
  const amount = a.refundLabel
    ? `Refund ${a.refundLabel} of the ${a.depositLabel} deposit${a.feeLabel ? `, and keep the ${a.feeLabel} cancellation fee` : ""}.`
    : `Refund the ${a.depositLabel} deposit.`;
  const where = a.paidLabel
    ? `It was paid by card through Stripe ${a.paidLabel}.`
    : "It was paid by card through Stripe.";
  const find = a.email ? ` In Stripe, search ${a.email}, open that payment and press Refund.` : " In Stripe, open Payments and find it by the client's name.";
  return `${amount} ${where}${find} Then mark it refunded here.`;
}

// The one-tap refund is offered only when the money was a Stripe card payment and the policy set an amount.
export function canRefundNow(r: { status: string; cancel_refund?: unknown; cancel_refund_cents?: unknown; deposit_paid_at?: unknown; refunded_at?: unknown; qb_deposit_invoice_id?: unknown }): boolean {
  return r.status === "cancelled" && !!r.cancel_refund && !r.refunded_at && !!r.deposit_paid_at
    && typeof r.cancel_refund_cents === "number" && r.cancel_refund_cents > 0
    && typeof r.qb_deposit_invoice_id === "string" && r.qb_deposit_invoice_id.startsWith("cs_");
}
