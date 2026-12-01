import { formatMoney } from "./pricing";

// A text with the balance and the pay link, for Cory to tap send. Email alone gets missed or lands in
// spam; a text with the same link is what most people actually see.
export function balanceText(name: string, balanceCents: number, link: string): string {
  const first = name.trim().split(/\s+/)[0] || "there";
  return `Hi ${first}, thank you for having us out. Your balance of ${formatMoney(balanceCents)} is here: ${link} Your report is released as soon as it is paid. Coastal Air Assessments`;
}
