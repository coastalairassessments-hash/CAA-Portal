import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canDeleteJob, canMoveJob, parseMove } from "./ownerEdit";

describe("canDeleteJob", () => {
  it("lets the owner delete a booked job with no money or visit", () => {
    expect(canDeleteJob({ status: "confirmed" })).toBe(true);
  });
  it("keeps jobs with a paid deposit, a paid balance, an invoice or a started visit", () => {
    expect(canDeleteJob({ status: "confirmed", deposit_paid_at: "x" })).toBe(false);
    expect(canDeleteJob({ status: "confirmed", final_paid_at: "x" })).toBe(false);
    expect(canDeleteJob({ status: "confirmed", qb_invoice_id: "cs_1" })).toBe(false);
    expect(canDeleteJob({ status: "confirmed", arrived_at: "x" })).toBe(false);
  });
  it("still lets unbooked requests go", () => {
    expect(canDeleteJob({ status: "new" })).toBe(true);
    expect(canDeleteJob({ status: "cancelled", deposit_paid_at: "x" })).toBe(false);
  });
});

describe("canMoveJob", () => {
  it("moves a booked job that has not started", () => {
    expect(canMoveJob({ status: "confirmed" })).toBe(true);
    expect(canMoveJob({ status: "confirmed", arrived_at: "x" })).toBe(false);
    expect(canMoveJob({ status: "confirmed", left_at: "x" })).toBe(false);
    expect(canMoveJob({ status: "cancelled" })).toBe(false);
  });
});

describe("parseMove", () => {
  it("takes any real day and any time of day, such as Thursday at 2 PM", () => {
    expect(parseMove({ date: "2026-12-03", time: "14:00" })).toEqual({ ok: true, date: "2026-12-03", time: "14:00" });
  });
  it("refuses nonsense", () => {
    expect(parseMove({ date: "2026-02-31", time: "14:00" }).ok).toBe(false);
    expect(parseMove({ date: "2026-12-03", time: "25:00" }).ok).toBe(false);
  });
});

describe("wiring", () => {
  const actions = readFileSync("app/admin/actions.ts", "utf8");
  const view = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
  it("the move action writes the new day and time and reports an overlap", () => {
    expect(actions).toMatch(/confirmed_date: to\.date, confirmed_time: to\.time/);
    expect(actions).toContain("moveclash");
    expect(actions).toContain("canMoveJob(r)");
  });
  it("delete asks canDeleteJob and may remove a booked job", () => {
    expect(actions).toContain("!canDeleteJob(r)");
    expect(actions).toMatch(/"cancelled", "confirmed"\]/);
  });
  it("the job page offers Move and Delete", () => {
    expect(view).toContain("<form action={moveJob}");
    expect(view).toContain("canDeleteJob(r as never)");
  });
});

describe("telling the client after a move", () => {
  it("writes a ready text with the new day and time", async () => {
    const { movedText } = await import("./confirm");
    const t = movedText("Pat Client", "Thu, Dec 3", "2:00 PM");
    expect(t).toContain("Hi Pat");
    expect(t).toContain("Thu, Dec 3 at 2:00 PM");
  });
  it("the moved banner offers a one-tap text", () => {
    const view = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    expect(view).toMatch(/smsLink\(String\(r\.phone\), movedText\(/);
  });
});
