import { algoliasearch } from 'algoliasearch';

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
export const ALGOLIA_PRODUCT_INDEX = readEnv('REACT_APP_ALGOLIA_PRODUCT_INDEX');

export const searchClient = algoliasearch(ALGOLIA_APP_ID, ALGOLIA_SEARCH_API_KEY);
