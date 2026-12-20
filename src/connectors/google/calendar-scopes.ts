export const calendarScopes = [
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events",
] as const;
export function hasCalendarAccess(scopes: readonly string[]) {
  return scopes.includes("https://www.googleapis.com/auth/calendar") ||
    calendarScopes.every(scope=>scopes.includes(scope));
}
