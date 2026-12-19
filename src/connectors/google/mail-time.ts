import { Temporal } from "@js-temporal/polyfill";
export function todaySearch(timezone: string, now: Date = new Date()) {
  const day=Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(timezone).startOfDay();
  const tomorrow=day.add({days:1}).startOfDay();
  return `after:${Math.floor(day.epochMilliseconds/1000)} before:${Math.floor(tomorrow.epochMilliseconds/1000)}`;
}
export function validTimezone(value: string) {
  try { new Intl.DateTimeFormat("en-US",{timeZone:value}).format(); return true; } catch { return false; }
}
