// One line that says exactly what has been paid, so "paid" never hides whether the final bill is still open.
export function payStatusLine(r: { status: string; deposit_paid_at?: string | null; final_paid_at?: string | null }, contractor: boolean): string | null {
  if (r.status !== "confirmed" && !r.final_paid_at) return null;
  const final = r.final_paid_at ? "Final invoice paid" : "Final invoice not paid";
  if (contractor) return final;
  return `${r.deposit_paid_at ? "Deposit paid" : "Deposit not paid"} · ${final}`;
}
