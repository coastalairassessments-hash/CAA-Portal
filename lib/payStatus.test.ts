import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { payStatusLine } from "./payStatus";

describe("payStatusLine", () => {
  const c = { status: "confirmed" };
  it("deposit only", () => expect(payStatusLine({ ...c, deposit_paid_at: "x" }, false)).toBe("Deposit paid · Final invoice not paid"));
  it("both", () => expect(payStatusLine({ ...c, deposit_paid_at: "x", final_paid_at: "y" }, false)).toBe("Deposit paid · Final invoice paid"));
  it("neither", () => expect(payStatusLine(c, false)).toBe("Deposit not paid · Final invoice not paid"));
  it("contractor has no deposit", () => {
    expect(payStatusLine(c, true)).toBe("Final invoice not paid");
    expect(payStatusLine({ ...c, final_paid_at: "y" }, true)).toBe("Final invoice paid");
  });
  it("not booked yet shows nothing", () => expect(payStatusLine({ status: "new" }, false)).toBeNull());
});

describe("wiring", () => {
  it("job page shows it, Office and Add link contractors", () => {
    expect(readFileSync("app/admin/[id]/JobView.tsx", "utf8")).toContain("payStatusLine(");
    expect(readFileSync("app/admin/more/page.tsx", "utf8")).toContain("/admin/contractors");
    expect(readFileSync("app/admin/add/page.tsx", "utf8")).toContain("Schedule a visit (today or later)");
  });
});

describe("week shows the whole week", () => {
  it("does not hide days before today", () => {
    expect(readFileSync("app/admin/week/page.tsx", "utf8")).not.toMatch(/d\.date >= today/);
  });
});

describe("Money drawer", () => {
  it("says final paid and zeroes the balance once final is paid", () => {
    const d = readFileSync("app/admin/[id]/Drawers.tsx", "utf8");
    expect(d).toContain("final paid");
    expect(d).toContain("Final invoice paid");
    expect(d).toMatch(/final_paid_at && inv\.balance > 0 \? formatMoney\(0\)/);
  });
});

describe("Home add-a-job-any-time button", () => {
  it("Home schedule offers it and the owner form has no client time rules", () => {
    expect(readFileSync("app/admin/today/Schedule.tsx", "utf8")).toContain("+ Add a job to a day (any time)");
    expect(readFileSync("lib/contractorJob.ts", "utf8")).not.toContain("LATEST_START");
  });
});

describe("Home premium look is scoped to Home", () => {
  it("Home carries adm-home and the css targets it", () => {
    expect(readFileSync("app/admin/today/page.tsx", "utf8")).toContain("adm-wrap adm-home");
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".adm-home .adm-card.hero");
    expect(css).not.toMatch(/^\.adm-card\.hero \{[^}]*linear-gradient\(160deg/m);
  });
});

describe("every appointment shows on Home", () => {
  const row = (id: string, date: string, time: string) => ({ id, status: "confirmed", name: id, issue: "", confirmed_date: date, confirmed_time: time, preferred_date: null, preferred_time: null, block_hours: 1 });
  it("lists a 2 PM visit and a Friday visit, Week page unchanged", async () => {
    const { buildWeek } = await import("./week");
    const mon = "2026-12-07";
    const rows = [row("a", "2026-12-08", "14:00:00"), row("b", "2026-12-11", "10:00:00")];
    const home = buildWeek(rows, mon, [], true);
    expect(home.find((d) => d.date === "2026-12-08")!.extra.map((r) => r.id)).toEqual(["a"]);
    expect(home.some((d) => d.date === "2026-12-11")).toBe(true);
    expect(buildWeek(rows, mon).length).toBe(4);
  });
});

describe("off-slot appointments are blocks", () => {
  it("Home draws each extra appointment as a block, not a list row", () => {
    const src = readFileSync("app/admin/today/Schedule.tsx", "utf8");
    expect(src).toContain('className="wk-cell booked"');
    expect(src).not.toContain("adm-need");
  });
});

describe("job address can be edited", () => {
  it("the job page has an address form wired to saveAddress, and the action writes only address fields", () => {
    const page = readFileSync("app/admin/[id]/JobView.tsx", "utf8");
    expect(page).toContain("<form action={saveAddress}");
    expect(page).toContain("Edit address");
    expect(page.indexOf("<form action={saveAddress}")).toBeLessThan(page.indexOf("Contact <span"));
    const act = readFileSync("app/admin/actions.ts", "utf8");
    expect(act).toContain("update({ address, city: city || null, zip: zip || null })");
  });
});
