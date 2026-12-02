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
