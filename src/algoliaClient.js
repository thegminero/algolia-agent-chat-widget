function readEnv(name, { required = true } = {}) {
  const raw = process.env[name];
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (required && !value) {
    throw new Error(
      `[Algolia] Missing ${name}. Copy .env.example to .env at the project root, ` +
        `fill in real values, then restart the dev server.`
    );
  }
  return value || undefined;
}

// These three values are genuinely all this widget needs. There is no
// index-name variable, on purpose — see NOTES.md section 0. In short: an
// Agent Studio agent can search up to 10 indices and picks one per query,
// so there's no single fixed index to put in an env var. When it matters
// (e.g. for Insights click attribution), the index actually used for a
// given tool call is already present in the completions response itself
// (`part.input.index`) — see extractAgentResponse() in AgentChatWidget.js.
export const ALGOLIA_APP_ID = readEnv('REACT_APP_ALGOLIA_APP_ID');
export const ALGOLIA_SEARCH_API_KEY = readEnv('REACT_APP_ALGOLIA_SEARCH_API_KEY');
export const ALGOLIA_AGENT_ID = readEnv('REACT_APP_ALGOLIA_AGENT_ID');
