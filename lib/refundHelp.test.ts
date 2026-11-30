import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { refundInstructions, stripeSearchUrl } from "./refundHelp";

const base = { depositLabel: "$513.75", refundLabel: null, feeLabel: null, email: "pat@x.com", paidLabel: "Nov 19, 5:50 PM" };

describe("refundInstructions", () => {
  it("says it was paid in Stripe, when, and what to search", () => {
    const t = refundInstructions(base);
    expect(t).toContain("Refund the $513.75 deposit.");
    expect(t).toContain("paid by card through Stripe Nov 19, 5:50 PM");
    expect(t).toContain("search pat@x.com");
    expect(t).not.toMatch(/QuickBooks/);
  });
  it("states the exact refund and the fee kept for a late cancel", () => {
    const t = refundInstructions({ ...base, refundLabel: "$263.75", feeLabel: "$250.00" });
    expect(t).toContain("Refund $263.75 of the $513.75 deposit, and keep the $250.00 cancellation fee.");
  });
  it("still helps when there is no email or paid date", () => {
    const t = refundInstructions({ ...base, email: null, paidLabel: null });
    expect(t).toContain("paid by card through Stripe.");
    expect(t).toContain("find it by the client's name");
  });
  it("builds a safe Stripe search link", () => {
    expect(stripeSearchUrl("a+b@x.com")).toBe("https://dashboard.stripe.com/search?query=a%2Bb%40x.com");
  });
});

describe("the job screen and public pages", () => {
  it("the refund card uses the Stripe instructions and link", () => {
    const src = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    expect(src).toContain("refundInstructions({");
    expect(src).toContain("stripeSearchUrl(r.email)");
    expect(src).not.toContain("deposit in QuickBooks");
  });
  it("the public pages name Stripe, not QuickBooks, as the card processor", () => {
    expect(readFileSync("app/page.tsx", "utf8")).not.toContain("processed securely through QuickBooks");
    expect(readFileSync("app/privacy/page.tsx", "utf8")).not.toContain("processed by QuickBooks Payments");
    expect(readFileSync("app/privacy/page.tsx", "utf8")).toContain("processed by Stripe");
  });
});
