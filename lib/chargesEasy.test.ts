import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCharge } from "./charges";

const ID = "9c677f2f-d0db-4371-91f9-1e2231105703";
const charges = readFileSync("app/admin/[id]/Charges.tsx", "utf8");
const actions = readFileSync("app/admin/chargeActions.ts", "utf8");
const job = readFileSync("app/admin/[id]/JobView.tsx", "utf8");

describe("adding to the invoice is a tap or two", () => {
  it("offers samples, the trip fee and something else as separate quick adds", () => {
    expect(charges).toContain('{hidden("sample")}');
    expect(charges).toContain('{hidden("trip")}');
    expect(charges).toContain('{hidden("other")}');
    expect(charges).toContain("Add trip fee ($350)");
  });
  it("a sample add needs only a count, and the trip fee needs nothing", () => {
    expect(parseCharge({ id: ID, preset: "sample", qty: "3", description: "", price: "" }).success).toBe(true);
    expect(parseCharge({ id: ID, preset: "trip", qty: "", description: "", price: "" }).success).toBe(true);
    expect(parseCharge({ id: ID, preset: "other", qty: "", description: "", price: "" }).success).toBe(false);
  });
  it("after a change from the invoice panel you land back on the bill", () => {
    expect(job).toContain('back="invoice"');
    expect(actions).toContain('back === "invoice" ? "invoice" : "money"');
    expect(actions.match(/form\.get\("back"\)/g)?.length).toBeGreaterThanOrEqual(5);
    expect(charges).toContain('name="back"');
  });
});
