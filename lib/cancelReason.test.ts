import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CANCEL_REASONS, cancelReasonLabel, parseCancelReason } from "./cancelReason";
import { cancellations, type DashRow } from "./dashboard";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("parseCancelReason", () => {
  it("keeps a known reason and a trimmed note", () => {
    expect(parseCancelReason(form({ reason: "price", reason_note: "  too high  " }))).toEqual({ reason: "price", note: "too high" });
  });
  it("stores none for a missing or unknown reason, and drops a note with no reason", () => {
    expect(parseCancelReason(form({}))).toEqual({ reason: null, note: null });
    expect(parseCancelReason(form({ reason: "bogus", reason_note: "x" }))).toEqual({ reason: null, note: null });
  });
  it("caps the note at 300 characters", () => {
    expect(parseCancelReason(form({ reason: "other", reason_note: "a".repeat(500) })).note).toHaveLength(300);
  });
  it("labels each reason, and none", () => {
    expect(cancelReasonLabel("no_time")).toBe("No date or time that works for me");
    expect(cancelReasonLabel(null)).toBe("No reason given");
  });
});

describe("the reasons are wired end to end", () => {
  it("the database accepts every reason the form offers", () => {
    const sql = readFileSync("supabase/migrations/0033_cancel_reason.sql", "utf8");
    for (const r of CANCEL_REASONS) expect(sql).toContain(`'${r.key}'`);
  });
  it("both client cancel forms ask, and the action saves it", () => {
    const page = readFileSync("app/booking/[token]/page.tsx", "utf8");
    expect(page).toContain('<CancelReason id="late" />');
    expect(page).toContain('<CancelReason id="plain" />');
    const act = readFileSync("app/booking/actions.ts", "utf8");
    expect(act).toContain("cancel_reason: why.reason");
    expect(act).toContain("cancel_note: why.note");
  });
  it("Home reads the reason and shows it", () => {
    expect(readFileSync("app/admin/today/page.tsx", "utf8")).toContain("cancelled_at, cancel_reason");
    expect(readFileSync("app/admin/today/parts.tsx", "utf8")).toContain("c.byReason.map");
  });
});

describe("cancellations by reason", () => {
  const NOW = new Date("2026-10-26T17:00:00Z");
  const row = (id: string, reason: string | null, at: string): DashRow => ({
    id, status: "cancelled", source: "client", issue: "musty_smell", name: "A", confirmed_date: null, confirmed_time: null,
    deposit_cents: null, deposit_paid_at: null, arrived_at: null, left_at: null, lab_samples: null, extras_cents: 0,
    final_paid_at: null, final_invoice_no: null, cancel_refund: null, refunded_at: null, cancelled_at: at, cancel_reason: reason,
  });
  it("counts the last 30 days by reason, most common first, and none for no reason", () => {
    const rows = [
      row("1", "price", "2026-10-25T12:00:00Z"),
      row("2", "no_time", "2026-10-20T12:00:00Z"),
      row("3", null, "2026-10-22T12:00:00Z"),
      row("4", "no_time", "2026-10-21T12:00:00Z"),
      row("5", "price", "2026-08-01T12:00:00Z"), // too old
    ];
    expect(cancellations(rows, NOW).byReason).toEqual([
      { reason: "no_time", n: 2 },
      { reason: "price", n: 1 },
      { reason: "none", n: 1 },
    ]);
  });
});
