import { addDays, isRealDate } from "./dates";

// Every day from `from` to `to`, both included. Empty if either is not a real date or the range runs backwards or past 60 days.
export function rangeDays(from: string, to: string): string[] {
  if (!isRealDate(from) || !isRealDate(to) || to < from) return [];
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 61; d = addDays(d, 1)) days.push(d);
  return days.length > 60 ? [] : days;
}
