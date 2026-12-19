# Connectors

Provider implementations will live in separate folders here (google, then notion,
slack, github). Start with read-only tools, validate inputs with zod, and resolve
the authenticated user on every call. Never log tokens or provider content.
