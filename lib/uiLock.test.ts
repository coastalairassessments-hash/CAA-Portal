import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import lock from "./uiLock.json";

// Cory's screens are frozen. Every link and button label below must stay in the file it is listed under.
// To remove or rename one on purpose, Cory has to say so; then edit lib/uiLock.json in the same change.
describe("admin screens keep their buttons and links", () => {
  for (const [file, items] of Object.entries(lock as Record<string, string[]>)) {
    it(file, () => {
      const src = readFileSync(file, "utf8");
      const missing = items.filter((i) => !src.includes(i));
      expect(missing, `Removed or renamed in ${file}`).toEqual([]);
    });
  }
});
