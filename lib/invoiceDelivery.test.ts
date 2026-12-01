import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { balanceText } from "./invoiceText";

const actions = readFileSync("app/admin/actions.ts", "utf8");
const card = actions.slice(actions.indexOf("async function sendBalanceByCard"), actions.indexOf("export async function sendFinalInvoice"));
const panel = readFileSync("app/admin/[id]/Invoice.tsx", "utf8");
const job = readFileSync("app/admin/[id]/JobView.tsx", "utf8");

describe("balanceText", () => {
  it("greets by first name, states the balance and carries the pay link", () => {
    const t = balanceText("Brittany Shear", 51375, "https://book.example/booking/abc/balance");
    expect(t).toContain("Hi Brittany,");
    expect(t).toContain("$513.75");
    expect(t).toContain("https://book.example/booking/abc/balance");
  });
});

describe("the final invoice reaches the client two ways and a failed email is not silent", () => {
  it("logs the email, so a failure shows on Home, and clears the flag when it goes", () => {
    expect(card).toContain("await sendLogged(supabase!, id, {");
    expect(card).not.toContain("await sendEmail(");
    expect(card).toContain("email_failed_at: null");
  });
  it("lands back on the invoice panel after sending", () => {
    expect(card).toContain('"invoice-unsent"}#invoice`');
  });
  it("offers the text with the same link, and makes it the next step right after sending", () => {
    expect(panel).toContain("Also text the pay link");
    expect(panel).toContain("balanceLink(token");
    expect(panel).toContain('justSent ? "adm-btn primary wide"');
    expect(job).toContain('justSent={query.saved === "invoice"}');
    expect(job).toContain("tap Also text the pay link");
  });
});
