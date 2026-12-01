import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { invoiceStatus, owedList } from "./owed";
import { looksLikeBot } from "./linkView";
import type { DashRow } from "./dashboard";

const NOW = new Date("2026-12-01T15:00:00Z");
const base = { left_at: "2026-11-19T20:00:00Z" };

describe("invoiceStatus", () => {
  it("says not sent when no invoice went out", () => {
    const s = invoiceStatus(base, NOW);
    expect(s.key).toBe("not_sent");
    expect(s.tone).toBe("red");
    expect(s.text).toContain("12 days ago");
  });
  it("flags a failed email above everything else", () => {
    const s = invoiceStatus({ ...base, final_invoiced_at: "2026-11-30T22:18:00Z", email_failed_at: "2026-11-30T22:19:00Z", final_viewed_at: "2026-11-30T23:00:00Z" }, NOW);
    expect(s.key).toBe("email_failed");
  });
  it("says opened but not paid once the link was viewed", () => {
    const s = invoiceStatus({ ...base, final_invoiced_at: "2026-11-30T22:18:00Z", final_viewed_at: "2026-12-01T13:00:00Z", final_view_count: 3, invoice_reminders: 1 }, NOW);
    expect(s.key).toBe("opened");
    expect(s.text).toContain("3 times");
    expect(s.text).toContain("1 of 3 reminders");
  });
  it("says link not opened, and turns red after three days", () => {
    const fresh = invoiceStatus({ ...base, final_invoiced_at: "2026-11-30T22:18:00Z" }, NOW);
    expect(fresh.key).toBe("sent");
    expect(fresh.tone).toBe("amber");
    expect(fresh.text).toContain("link not opened yet");
    expect(invoiceStatus({ ...base, final_invoiced_at: "2026-11-26T22:18:00Z" }, NOW).tone).toBe("red");
  });
});

const row = (o: Partial<DashRow>): DashRow => ({
  id: "x", status: "confirmed", source: "client", issue: "air_quality", name: "Test Person", confirmed_date: "2026-11-19", confirmed_time: "09:00",
  deposit_cents: 51375, deposit_paid_at: "2026-11-01T00:00:00Z", arrived_at: "2026-11-19T14:00:00Z", left_at: "2026-11-19T16:00:00Z", lab_samples: 0, extras_cents: 0,
  final_paid_at: null, final_invoice_no: null, cancel_refund: null, refunded_at: null, phone: "+15551234567", public_token: "tok", ...o,
});

describe("owedList", () => {
  const link = (t: string) => `https://book.example/booking/${t}/balance`;
  it("lists only finished unpaid jobs, not-sent first", () => {
    const list = owedList(
      [row({ id: "a", name: "Sent", final_invoiced_at: "2026-11-30T22:00:00Z" }), row({ id: "b", name: "Unsent" }), row({ id: "c", name: "Paid", final_paid_at: "2026-11-25T00:00:00Z" }), row({ id: "d", name: "Upcoming", left_at: null })],
      NOW, link,
    );
    expect(list.map((o) => o.id)).toEqual(["b", "a"]);
  });
  it("offers a text only after an invoice was sent", () => {
    const [unsent, sent] = [owedList([row({})], NOW, link)[0], owedList([row({ final_invoiced_at: "2026-11-30T22:00:00Z" })], NOW, link)[0]];
    expect(unsent.sms).toBeNull();
    expect(sent.sms).toContain("sms:+15551234567");
    expect(decodeURIComponent(sent.sms!)).toContain("https://book.example/booking/tok/balance");
  });
});

describe("looksLikeBot", () => {
  it("treats scanners and empty agents as bots and phones as people", () => {
    expect(looksLikeBot("")).toBe(true);
    expect(looksLikeBot(null)).toBe(true);
    expect(looksLikeBot("Mozilla/5.0 (compatible; Barracuda Sentinel)")).toBe(true);
    expect(looksLikeBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Safari/604.1")).toBe(false);
  });
});

describe("wiring", () => {
  it("the pay-link route records views only for people, before the redirect", () => {
    const src = readFileSync("app/booking/[token]/balance/route.ts", "utf8");
    expect(src).toMatch(/looksLikeBot\(/);
    expect(src).toContain("final_view_count");
    expect(src.indexOf("final_view_count")).toBeLessThan(src.indexOf("await getCheckout("));
  });
  it("Home renders the owed list from the owed rows", () => {
    const src = readFileSync("app/admin/today/page.tsx", "utf8");
    expect(src).toMatch(/<OwedList items=\{owedList\(all, new Date\(\)/);
    expect(src).toContain("public_token");
  });
});
