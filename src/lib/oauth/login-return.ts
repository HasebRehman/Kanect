export function safeLoginReturn(value: unknown) {
  return typeof value === "string" && /^\/(?:authorize|oauth\/consent)\?request=[0-9a-f-]{36}$/i.test(value) ? value : "/dashboard";
}
