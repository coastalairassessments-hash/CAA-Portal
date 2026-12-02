import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canRefundNow } from "./refundHelp";
import { refundCheckout } from "./stripePay";

const ok = { status: "cancelled", cancel_refund: true, cancel_refund_cents: 51375, deposit_paid_at: "x", refunded_at: null, qb_deposit_invoice_id: "cs_live_1" };

describe("canRefundNow", () => {
  it("offers the refund for a paid Stripe deposit with an amount", () => {
    expect(canRefundNow(ok)).toBe(true);
  });
  it("does not when already refunded, unpaid, no amount, not a card payment or not cancelled", () => {
    expect(canRefundNow({ ...ok, refunded_at: "x" })).toBe(false);
    expect(canRefundNow({ ...ok, deposit_paid_at: null })).toBe(false);
    expect(canRefundNow({ ...ok, cancel_refund_cents: 0 })).toBe(false);
    expect(canRefundNow({ ...ok, qb_deposit_invoice_id: "12345" })).toBe(false);
    expect(canRefundNow({ ...ok, status: "confirmed" })).toBe(false);
  });
});

describe("refundCheckout", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("refunds the payment behind the checkout once, for the amount, with an idempotency key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const body = url.includes("checkout/sessions") ? { payment_intent: "pi_1", payment_status: "paid" } : url.includes("refunds?") ? { data: [] } : { id: "re_1" };
      return { ok: true, status: 200, json: async () => body } as Response;
    });
    expect(await refundCheckout("cs_1", 51375, "refund-job1")).toEqual({ id: "re_1" });
    const refund = calls[2];
    expect(refund.url).toContain("/refunds");
    expect(String(refund.init?.body)).toContain("payment_intent=pi_1");
    expect(String(refund.init?.body)).toContain("amount=51375");
    expect((refund.init?.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^refund-job1-\d+$/);
  });
  it("returns the refund that already exists instead of refunding twice", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      const body = url.includes("checkout/sessions") ? { payment_intent: "pi_1", payment_status: "paid" } : { data: [{ id: "re_old", amount: 51375, status: "succeeded" }] };
      return { ok: true, status: 200, json: async () => body } as Response;
    });
    expect(await refundCheckout("cs_1", 51375, "refund-job1")).toEqual({ id: "re_old" });
    expect(calls.some((u) => u.endsWith("/refunds"))).toBe(false);
  });
  it("refuses a payment Stripe does not show as paid", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, json: async () => ({ payment_intent: "pi_1", payment_status: "unpaid" }) }) as Response);
    await expect(refundCheckout("cs_1", 100, "k")).rejects.toThrow(/not found as paid/);
  });
});

describe("wiring", () => {
  const actions = readFileSync("app/admin/actions.ts", "utf8");
  const view = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
  it("marks refunded only after Stripe accepted the refund", () => {
    const fn = actions.slice(actions.indexOf("export async function refundNow"), actions.indexOf("export async function markRefunded"));
    expect(fn.indexOf("refundCheckout(")).toBeGreaterThan(-1);
    expect(fn.indexOf("redirect(`/admin/${id}?error=refund`)")).toBeLessThan(fn.indexOf("refunded_at: new Date()"));
    expect(fn).toContain("canRefundNow(r)");
  });
  it("the cancelled job offers the one-tap refund", () => {
    expect(view).toContain("<form action={refundNow}>");
  });
});
