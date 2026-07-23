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

// These three values are all this widget needs. Notably, there is NO index
// name here: the product index the agent searches against is configured
// entirely server-side in Agent Studio (see NOTES.md, section 1). Any
// product data the widget displays for the *current* page is passed in as a
// prop by the host app (which already has it loaded) — see App.js.
export const ALGOLIA_APP_ID = readEnv('REACT_APP_ALGOLIA_APP_ID');
export const ALGOLIA_SEARCH_API_KEY = readEnv('REACT_APP_ALGOLIA_SEARCH_API_KEY');
export const ALGOLIA_AGENT_ID = readEnv('REACT_APP_ALGOLIA_AGENT_ID');
