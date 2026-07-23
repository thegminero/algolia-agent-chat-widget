# Algolia Agent Studio — Chat Widget (Reference Implementation)

A small, standalone React app demonstrating a conversational shopping-assistant
widget built on [Algolia Agent Studio](https://www.algolia.com/products/agent-studio).

This was extracted from a production demo to share the integration pattern
with partners/customers evaluating Agent Studio. **All credentials in this
repo are placeholders** — see [Setup](#setup) below.

## What's included

- `src/AgentChatWidget.js` — the widget itself: floating chat bubble, panel UI,
  message history, and the calls to the Agent Studio completions endpoint.
- `src/algoliaClient.js` — thin wrapper that reads Algolia config from
  environment variables and creates the search client.
- `src/usePageContext.js` — example of deriving a "page context" (home /
  search / category / product) from the current route, used to greet the
  shopper contextually and to decide when to fetch product data.
- `src/App.js` — a minimal demo shell with a few routes so you can see the
  widget's behavior change per page.
- `NOTES.md` — integration gotchas / working insights discovered while
  building this against the real Agent Studio API.

## How it works

1. **Context detection.** The host app computes a `context` object (e.g.
   `{ type: 'product', productId: 'abc123' }`) from its own routing and
   passes it to `<AgentChatWidget context={...} />`.
2. **Product enrichment (optional).** When `context.type === 'product'`, the
   widget fetches that product from your Algolia product index and keeps it
   in state. When the shopper sends a message, a plain-text summary of the
   product is silently prepended to their message (toggleable in the UI),
   so the agent can answer product-specific questions without any backend
   changes.
3. **Calling the agent.** On send, the widget `POST`s the full conversation
   (as `{ role, parts: [{ text }] }` messages) to:
   ```
   https://<APP_ID>.algolia.net/agent-studio/1/agents/<AGENT_ID>/completions?stream=false&compatibilityMode=ai-sdk-5
   ```
   authenticated with a **search-only** API key that has Agent Studio
   permissions enabled.
4. **Rendering the reply.** The response's text part is rendered as a chat
   bubble. If the agent invoked its Algolia search tool, the returned hits
   are rendered below the text as clickable product cards.

## Setup

### Prerequisites

- Node.js v18+
- An Algolia application with:
  - A product index (any e-commerce-shaped index works; adjust field names
    in `AgentChatWidget.js` — see the `CUSTOMIZE` comments — to match yours)
  - An Agent Studio agent, **published/active**, configured with the
    `algolia_search_index` tool pointed at that index
  - A search-only API key with Agent Studio access enabled

### Install & run

```bash
npm install
cp .env.example .env
# edit .env with your real Algolia App ID, search key, agent ID, and index name
npm start
```

Then open [http://localhost:3000](http://localhost:3000). Click the chat
bubble in the bottom-right corner. Use the nav links to see the greeting
change based on page context.

### Environment variables

All variables live in `.env` (git-ignored) — see `.env.example` for the
full list with comments:

| Variable | Description |
|---|---|
| `REACT_APP_ALGOLIA_APP_ID` | Your Algolia Application ID |
| `REACT_APP_ALGOLIA_SEARCH_API_KEY` | Search-only key with Agent Studio permissions |
| `REACT_APP_ALGOLIA_AGENT_ID` | Agent Studio agent ID (Agent Studio > your agent > Settings) |
| `REACT_APP_ALGOLIA_PRODUCT_INDEX` | Name of your product index |

## Customizing for your catalog

Search for `CUSTOMIZE` comments in `src/AgentChatWidget.js` and
`src/usePageContext.js` — these mark the spots you'll most likely need to
change:

- **Branding**: title/subtitle/colors at the top of `AgentChatWidget.js`.
- **Welcome messages**: `getWelcomeMessage()` — add/remove languages or
  context types.
- **Product field mapping**: `buildProductContextText()` and `ProductCard` —
  adjust to your index's actual attribute names.
- **Routing → context mapping**: `usePageContext.js` — adapt path patterns
  to your app's real routes.

## License

Demo / reference code — provided as-is for evaluation purposes.
