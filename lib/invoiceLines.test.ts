import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { finalInvoice } from "./billing";
import { invoiceLines } from "./invoiceLines";

const make = (o: Partial<Parameters<typeof finalInvoice>[0]> = {}) =>
  finalInvoice({ issue: "musty_smell", minutes: 135, samples: 2, extrasCents: 3500, depositPaidCents: 51375, ...o });

describe("invoiceLines", () => {
  it("lists each charge and takes the deposit off, adding up to the balance", () => {
    const inv = make();
    const lines = invoiceLines(inv, 135, 2);
    expect(lines.map((l) => l.label)).toEqual([
      "First hour",
      "Extra time, 5 x 15 min at $48.75 (2 hr 15 min on site)",
      "Lab samples, 2",
      "Other charges",
      "Deposit already paid",
    ]);
    const sum = lines.reduce((t, l) => t + (l.minus ? -l.cents : l.cents), 0);
    expect(sum).toBe(inv.balance);
  });
  it("leaves out extra time and samples that do not apply", () => {
    const lines = invoiceLines(make({ minutes: 50, samples: null, extrasCents: 0, depositPaidCents: null }), 50, 0);
    expect(lines.map((l) => l.label)).toEqual(["First hour"]);
  });
  it("bills only the trip fee when the property was not ready", () => {
    const inv = make({ tripOnly: true, extrasCents: 35000, samples: 3 });
    const lines = invoiceLines(inv, 135, 3);
    expect(lines.map((l) => l.label)).toEqual(["Trip fee and charges", "Deposit already paid"]);
    expect(lines.reduce((t, l) => t + (l.minus ? -l.cents : l.cents), 0)).toBe(inv.balance);
  });
});

describe("the job page has one way to send the final invoice", () => {
  const job = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
  it("shows the invoice panel from visit day until it is paid", () => {
    expect(job).toContain('const invoicing = r.status === "confirmed" && !r.final_paid_at && underway;');
    expect(job).toContain("r.confirmed_date <= todayInNewYork()");
    expect(job).toMatch(/\{invoicing && \(\s*<Invoice\b/);
  });
  it("does not carry a second Send button or a second charges form while the panel is showing", () => {
    expect(job).not.toContain("sendFinalInvoice");
    expect(job).toContain("invoicing ? undefined");
  });
  it("the panel's button is the one that sends", () => {
    const panel = readFileSync("app/admin/[id]/Invoice.tsx", "utf8");
    expect(panel).toContain("action={sendFinalInvoice}");
  });
});

describe("closing the visit and invoicing is one panel, one pair of buttons", () => {
  const panel = readFileSync("app/admin/[id]/Invoice.tsx", "utf8");
  const drawers = readFileSync("app/admin/[id]/Drawers.tsx", "utf8");
  const job = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
  it("the panel finishes the visit and sends in one tap, or finishes and sends later", () => {
    expect(panel).toContain("action={saveVisitTimes}");
    expect(panel).toContain('name="then" value="invoice">Finish and send the invoice');
    expect(panel).toContain("Finish, send the invoice later");
  });
  it("the old separate close form and its second pair of buttons are gone", () => {
    expect(drawers).not.toContain('id="close"');
    expect(drawers).not.toContain("Close the job and send the invoice");
    expect(job).not.toContain('href="#close"');
  });
});
