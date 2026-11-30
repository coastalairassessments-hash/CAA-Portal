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
