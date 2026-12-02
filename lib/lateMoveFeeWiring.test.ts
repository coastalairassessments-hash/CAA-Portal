import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const a = readFileSync("app/booking/actions.ts", "utf8");
const p = readFileSync("app/booking/[token]/page.tsx", "utf8");
describe("late reschedule fee wiring", () => {
  it("requires acceptance and bills the fee", () => {
    expect(a).toContain("Late reschedule fee (inside 24 hours)");
    expect(a).toContain("late=1");
    expect(p).toContain("Reschedule and pay the ${formatMoney(moveFee)} fee");
    expect(a).toContain(`form.get("accept") !== "on"`);
  });
});

describe("refund failure shows Stripe's reason", () => {
  it("passes why through the redirect and prints it", () => {
    const act = readFileSync("app/admin/actions.ts", "utf8");
    const jv = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    expect(act).toContain("error=refund&why=");
    expect(jv).toContain("Stripe said:");
  });
});

describe("refund button stays after a failed refund", () => {
  it("is not hidden by error=refund", () => {
    const jv = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    expect(jv).toContain("{canRefundNow(r as never) && (");
    expect(jv).not.toContain('canRefundNow(r as never) && query.error !== "refund"');
  });
});

describe("no double banner", () => {
  it("every specific error code is excluded from the generic banner", () => {
    const jv = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    const handled = [...jv.matchAll(/query\.error === "([a-z]+)"/g)].map((m) => m[1]);
    const line = jv.split("\n").find((l) => l.includes("Something did not save") === false && l.includes('.includes(String(query.error))')) ?? "";
    for (const code of new Set(handled)) expect(line, code).toContain(`"${code}"`);
  });
});

describe("Office screen stays simple", () => {
  it("keeps the contractor link and has no buttons that repeat a tile, tab or the + button", () => {
    const m = readFileSync("app/admin/more/page.tsx", "utf8");
    expect(m).toContain("/admin/contractors");
    expect(m).not.toContain("Who owes me");
    expect(m).not.toContain("Add a job or send an invoice");
    expect(m).toContain("/admin/payments");
  });
});
