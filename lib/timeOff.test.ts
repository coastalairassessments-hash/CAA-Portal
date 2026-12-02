import { describe, expect, it } from "vitest";
import { rangeDays } from "./timeOff";
import { readFileSync } from "node:fs";

describe("rangeDays", () => {
  it("includes both ends across a year change", () => {
    const d = rangeDays("2026-12-22", "2027-01-02");
    expect(d).toHaveLength(12);
    expect(d[0]).toBe("2026-12-22");
    expect(d[11]).toBe("2027-01-02");
  });
  it("one day works", () => expect(rangeDays("2026-12-25", "2026-12-25")).toEqual(["2026-12-25"]));
  it("rejects backwards, fake and huge ranges", () => {
    expect(rangeDays("2027-01-02", "2026-12-22")).toEqual([]);
    expect(rangeDays("2026-02-30", "2026-03-02")).toEqual([]);
    expect(rangeDays("2026-01-01", "2026-12-31")).toEqual([]);
  });
});

describe("time off wiring", () => {
  it("action closes whole days and the week page offers the form", () => {
    const a = readFileSync("app/admin/actions.ts", "utf8");
    expect(a).toMatch(/export async function closeRange[\s\S]*rangeDays[\s\S]*slot: "all"/);
    expect(readFileSync("app/admin/week/page.tsx", "utf8")).toContain("closeRange");
  });
});
