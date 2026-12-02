import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { POLICY_INTRO, POLICY_SECTIONS, POLICY_VERSION } from "./policy";

// If this fails, the policy wording changed. Add a new version instead of editing in place.
const V4_FINGERPRINT = "128a1429bf518416dd2eb3649dacaf1adadbac0c04cb89764fa112e61b576f22";

describe("booking policy", () => {
  it("has six sections in order", () => {
    expect(POLICY_SECTIONS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("matches the locked fingerprint for its version", () => {
    const hash = createHash("sha256").update(JSON.stringify({ POLICY_INTRO, POLICY_SECTIONS })).digest("hex");
    expect({ version: POLICY_VERSION, hash }).toEqual({ version: "v4-2026-12", hash: V4_FINGERPRINT });
  });
  it("states the prices and rules the app uses", () => {
    const all = JSON.stringify(POLICY_SECTIONS);
    expect(all).toContain("$195");
    expect(all).toContain("75%");
    expect(all).toContain("$85");
    expect(all).toContain("24 hours");
    expect(all).toContain("$250");
    expect(all).toContain("whether you cancel or reschedule");
  });
});

describe("PRV notice", () => {
  it("says a fail is still charged and not refunded", async () => {
    const { PRV_NOTICE } = await import("./policy");
    expect(PRV_NOTICE).toMatch(/charged in full/);
    expect(PRV_NOTICE).toMatch(/not refunded/);
  });
});
