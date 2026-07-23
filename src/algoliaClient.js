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

export const ALGOLIA_APP_ID = readEnv('REACT_APP_ALGOLIA_APP_ID');
export const ALGOLIA_SEARCH_API_KEY = readEnv('REACT_APP_ALGOLIA_SEARCH_API_KEY');
export const ALGOLIA_AGENT_ID = readEnv('REACT_APP_ALGOLIA_AGENT_ID');

// Used ONLY to attribute Insights click events on recommended product cards
// (algoliaInsights.js) — not for searching. The agent's own search tool is
// configured entirely server-side in Agent Studio and this app never needs
// to know that config. This value just needs to match the same underlying
// product index, since that's where the objectIDs the agent returns live.
// See NOTES.md section 0 for the full explanation. Optional: the widget
// works fine without it, it just won't be able to send click events.
export const ALGOLIA_PRODUCT_INDEX = readEnv('REACT_APP_ALGOLIA_PRODUCT_INDEX', {
  required: false,
});
