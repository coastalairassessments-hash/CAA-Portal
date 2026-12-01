import { durationLabel, QUARTER_HOUR_CENTS, type finalInvoice } from "./billing";
import { formatMoney } from "./pricing";

// The final invoice as a plain bill: one line per thing, then the deposit taken off. Pure, so the
// screen only draws what this says and the numbers cannot drift from finalInvoice().
export type InvoiceLine = { label: string; cents: number; minus?: boolean };

export function invoiceLines(inv: ReturnType<typeof finalInvoice>, minutes: number | null, samples: number): InvoiceLine[] {
  const lines: InvoiceLine[] = [];
  if (inv.tripOnly) {
    // Not ready or no access: only the charges (the trip fee) are billed.
  } else {
    lines.push({ label: "First hour", cents: inv.firstHour });
    if (inv.quarters > 0) {
      const on = minutes === null ? "" : ` (${durationLabel(minutes)} on site)`;
      lines.push({ label: `Extra time, ${inv.quarters} x 15 min at ${formatMoney(QUARTER_HOUR_CENTS)}${on}`, cents: inv.extraTime });
    }
    if (samples > 0) lines.push({ label: `Lab samples, ${samples}`, cents: inv.samples });
  }
  if (inv.extras > 0) lines.push({ label: inv.tripOnly ? "Trip fee and charges" : "Other charges", cents: inv.extras });
  if (inv.deposit > 0) lines.push({ label: "Deposit already paid", cents: inv.deposit, minus: true });
  return lines;
}
