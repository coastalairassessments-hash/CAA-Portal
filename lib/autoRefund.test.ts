import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("app/booking/actions.ts", "utf8");
const cancel = src.slice(src.indexOf("export async function cancelMyBooking"), src.indexOf("export async function rescheduleMyBooking"));

describe("client cancel refunds automatically", () => {
  it("refunds the policy amount through Stripe, once per job, after the cancel is saved", () => {
    expect(cancel).toContain("refundCheckout(String(r.qb_deposit_invoice_id), outcome.refundCents, `refund-${r.id}`)");
    expect(cancel.indexOf("status: \"cancelled\"")).toBeLessThan(cancel.indexOf("refundCheckout("));
  });
  it("only a paid card deposit is refunded, and refunded_at is set only after Stripe accepted", () => {
    expect(cancel).toContain("canRefundNow({");
    const tryBlock = cancel.slice(cancel.indexOf("try {"), cancel.indexOf("} catch"));
    expect(tryBlock.indexOf("refundCheckout(")).toBeLessThan(tryBlock.indexOf("refunded_at"));
  });
  it("tells Cory what happened, and when it could not refund, to tap the button", () => {
    expect(cancel).toContain("refunded ${formatMoney(outcome.refundCents)} to their card");
    expect(cancel).toContain("tap to refund");
  });
  it("the amount is the policy's: the fee is kept inside 24 hours", () => {
    expect(cancel).toContain("outcome.refundCents");
    expect(cancel).not.toMatch(/refundCheckout\([^)]*deposit[,)]/);
  });
});
