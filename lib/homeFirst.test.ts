import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("the app opens on Home", () => {
  it("sends the bare /admin address to Home, after the admin check", () => {
    const page = read("app/admin/page.tsx");
    expect(page).toContain('(await searchParams).tab === undefined) redirect("/admin/today")');
    expect(page.indexOf('rpc("is_admin")')).toBeLessThan(page.indexOf('redirect("/admin/today")'));
  });
  it("always asks for the Clients list by name so it does not bounce back to Home", () => {
    expect(read("app/admin/TabBar.tsx")).toContain('href: "/admin?tab=motion"');
    expect(read("app/admin/page.tsx")).toContain("href={`/admin?tab=${k}`}");
    expect(read("app/admin/today/parts.tsx")).not.toMatch(/href="\/admin">/);
  });
  it("shows the Cancellations card on Home and reads when each was cancelled", () => {
    const home = read("app/admin/today/page.tsx");
    expect(home).toContain("<Cancellations c={cancellations(all)} />");
    expect(home).toContain("referral_thanked_at, cancelled_at");
  });
});
