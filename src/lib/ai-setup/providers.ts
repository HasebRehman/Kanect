export const providers = {
  chatgpt: {
    name: "ChatGPT", icon: "/brand/chatgpt-official.svg", tagline: "Bring your mail into your chats.",
    openUrl: "https://chatgpt.com/plugins", docsUrl: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
    addTitle: "Add Kanect in ChatGPT", addText: "Open Plugins, choose Add, then Add custom MCP server. Some accounts show this under Apps.",
    finishText: "Create the plugin, then sign in when asked. On the Kanect permission page, choose Allow email actions.",
    chatText: "Start a new chat, type @, and select Kanect from the list before sending your message.",
    help: "In Advanced OAuth settings, use automatic registration (DCR). Leave client ID and secret empty. For chat actions request scopes gmail:read gmail:actions gmail:delete calendar:read apps:read.",
  },
  claude: {
    name: "Claude", icon: "/brand/claude-official.png", tagline: "A little more context for Claude.",
    openUrl: "https://claude.ai/", docsUrl: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
    addTitle: "Add Kanect in Claude", addText: "Open Settings, then Connectors. Add a custom web connector and name it Kanect.",
    finishText: "Connect the new connector. Sign in to Kanect and choose Allow email actions on the permission page.",
    chatText: "Open a new chat and enable the Kanect connector before sending your message.",
    help: "Choose OAuth for sign-in and Automatic registration (DCR) for the OAuth client. For chat actions request scopes gmail:read gmail:actions gmail:delete calendar:read apps:read.",
  },
  gemini: {
    name: "Gemini", icon: "/brand/gemini-official.png", tagline: "Your Gmail, with a Gemini perspective.",
    openUrl: "https://gemini.google.com/devmode", docsUrl: "https://developers.google.com/connected-apps/mcp/dev-mode/usage",
    addTitle: "Add Kanect in Gemini", addText: "In Gemini Apps Developer Mode, choose Create new to add a custom app.",
    finishText: "Connect and approve the permission request. Save the app as Kanect after its actions appear.",
    chatText: "Select or @mention Kanect in your Gemini chat, then send your message.",
    help: "Use Dynamic Client Registration in the authentication options. For chat actions request scopes gmail:read gmail:actions gmail:delete calendar:read apps:read. You do not need a client ID or secret. This feature may not be available on every account.",
  },
} as const;
export type ProviderId = keyof typeof providers;
export const providerIds = Object.keys(providers) as ProviderId[];
export function identifyProvider(name: string): ProviderId | null {
  const value=name.toLowerCase();
  if(value.includes("chatgpt")||value.includes("openai")) return "chatgpt";
  if(value.includes("claude")||value.includes("anthropic")) return "claude";
  if(value.includes("gemini")) return "gemini";
  return null;
}
export type AIConnection = {id:string;name:string;provider:ProviderId|null;expiresAt:string;canAct?:boolean;canCalendar?:boolean};
export type SetupStatus = {signedIn:boolean;email:string|null;gmail:"connected"|"missing"|"reconnect"|"unavailable";calendar?:"connected"|"missing"|"reconnect"|"unavailable";connections:AIConnection[];available:boolean};
