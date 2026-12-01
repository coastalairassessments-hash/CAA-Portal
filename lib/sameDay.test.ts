import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { slotStarted, startedToday } from "./availability";
import { parseRequest } from "./request";

// Tuesday Dec 1, 2026, 12:25 PM Eastern
const NOON = new Date("2026-12-01T17:25:00Z");
const good = {
  issue: "musty_smell", sizeBand: "under_2000", preferredDate: "2026-12-01", preferredTime: "12:30", name: "Pat Client", phone: "(772) 555-0142",
  email: "pat@example.com", address: "123 Ocean Blvd", city: "Stuart", zip: "34994", notes: "", textConsent: true, termsAccepted: true, website: "",
};

describe("same-day booking", () => {
  it("a slot stays open until its start time", () => {
    expect(slotStarted("12:30", NOON)).toBe(false);
    expect(slotStarted("10:00", NOON)).toBe(true);
    expect(slotStarted("12:30", new Date("2026-12-01T17:31:00Z"))).toBe(true);
  });
  it("lists only the slots that have already come", () => {
    expect(startedToday("2026-12-01", NOON)).toEqual([{ date: "2026-12-01", time: "10:00", hours: 1 }]);
  });
  it("accepts today at a slot still ahead and refuses one that started", () => {
    expect(parseRequest(good, NOON).success).toBe(true);
    expect(parseRequest({ ...good, preferredTime: "10:00" }, NOON).success).toBe(false);
  });
  it("the request page offers today and marks started slots taken", () => {
    const src = readFileSync("app/request/page.tsx", "utf8");
    expect(src).toContain("nextBookableDates(new Date(), 40, 0)");
    expect(src).toContain("startedToday(");
  });
});
