export function safeSetupReturn(value: unknown) {
  return typeof value === "string" && /^(?:\/connect-ai(?:\?ai=(?:chatgpt|claude|gemini))?|\/calendar|\/gmail(?:\/actions\/[0-9a-f-]{36})?)$/.test(value) ? value : undefined;
}
export function safeLoginReturn(value: unknown) {
  return safeSetupReturn(value) ?? (typeof value === "string" && /^\/(?:authorize|oauth\/consent)\?request=[0-9a-f-]{36}$/i.test(value) ? value : "/dashboard");
}
