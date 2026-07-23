# Algolia Agent Studio — Chat Widget (Reference Implementation)

A small, standalone React app demonstrating a conversational shopping-assistant
widget built on [Algolia Agent Studio](https://www.algolia.com/products/agent-studio).

This was extracted from a production demo to share the integration pattern
with partners/customers evaluating Agent Studio. **All credentials in this
repo are placeholders** — see [Setup](#setup) below.

## What's included

- `src/AgentChatWidget.js` — the widget itself: floating chat bubble, panel UI,
  message history, and the calls to the Agent Studio completions endpoint.
- `src/algoliaClient.js` — thin wrapper that reads Algolia/Agent Studio
  config (app ID, search key, agent ID) from environment variables.
- `src/algoliaInsights.js` — minimal Insights client that fires a `click`
  event when a shopper clicks a product card the agent recommended in chat.
- `src/usePageContext.js` — example of deriving a "page context" (home /
  search / category / product) from the current route, used to greet the
  shopper contextually and to decide what product data (if any) to pass in.
- `src/demoProducts.js` / `src/App.js` — a minimal demo shell with a few
  routes and mock product data standing in for "data your real page already
  has loaded", so you can see the widget's behavior change per page.
- `NOTES.md` — integration gotchas / working insights discovered while
  building this against the real Agent Studio API.

## How it works

1. **Context detection.** The host app computes a `context` object (e.g.
   `{ type: 'product', product: {...} }`) from its own routing/data and
   passes it to `<AgentChatWidget context={...} />`. Note this widget never
   queries Algolia directly itself — see [A note on "the index"](#a-note-on-the-index)
   below.
2. **Product enrichment (optional).** When `context.type === 'product'`, the
   widget takes the product object the host page passed in (the page already
   had it loaded to render itself) and, when the shopper sends a message, a
   plain-text summary of it is silently prepended to their message
   (toggleable in the UI) — so the agent can answer product-specific
   questions without any backend changes.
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
5. **Click tracking.** Clicking one of those product cards fires an Algolia
   Insights `click` event (`src/algoliaInsights.js`) before navigating,
   attributed to the exact index + queryID that tool call actually used
   (read from the response, not from config) — so chat-driven product
   clicks show up properly in Algolia's analytics, including click-through
   rate and position.

### A note on "the index"

This widget has **no concept of a product index name anywhere in its
config** — no env var, no constant. This isn't a simplification we made for
the demo; it's a hard requirement, verified against a live agent (see
`NOTES.md` section 0):

- An Agent Studio agent's `algolia_search_index` tool can be configured
  with **up to 10 indices**, and the agent picks whichever one fits the
  query per request — there is no single fixed index to hardcode or put in
  an env var, and it can change any time from the Agent Studio dashboard
  without this app knowing or caring.
- Even for Insights click attribution (`src/algoliaInsights.js`), where the
  Insights API strictly requires an `index` field per event, we don't
  configure one — we read the *actual* index used straight off the
  completions response for that specific tool call
  (`part.input.index`), along with its `queryID` (`part.output.queryID`)
  for proper click-through attribution. Both are always accurate, even if
  the agent used a different index than last time.
- Any product data the widget needs for the **current page** (to build the
  "product context" it prepends to the user's message) is passed in as a
  prop (`context.product`) by the host app, which already has that data
  loaded to render the page in the first place. The widget doesn't fetch it
  itself.

See `NOTES.md` section 0 for the full explanation, including a real
response payload from a live agent proving this.

## Setup

### Prerequisites

- Node.js v18+
- An Algolia application with:
  - A product index (any e-commerce-shaped index works)
  - An Agent Studio agent, **published/active**, configured with the
    `algolia_search_index` tool pointed at that index — this is where you
    tell Agent Studio which index to search, not in this app's code/env
  - A search-only API key with Agent Studio access enabled

### Install & run

```bash
npm install
cp .env.example .env
# edit .env with your real Algolia App ID, search key, and agent ID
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

That's the whole list — see [A note on "the index"](#a-note-on-the-index)
above for why there's no index variable, even for Insights.

## Customizing for your catalog

Search for `CUSTOMIZE` comments in `src/AgentChatWidget.js` and
`src/usePageContext.js` — these mark the spots you'll most likely need to
change:

- **Branding**: title/subtitle/colors at the top of `AgentChatWidget.js`.
- **Welcome messages**: `getWelcomeMessage()` — add/remove languages or
  context types.
- **Product field mapping**: `buildProductContextText()` and `ProductCard` —
  adjust to your own product object's actual field names.
- **Routing → context mapping**: `usePageContext.js` — adapt path patterns
  to your app's real routes, and wire `context.product` up to wherever your
  product page actually gets its data from (not the `demoProducts.js` map,
  which only exists for this standalone demo).

## License

Demo / reference code — provided as-is for evaluation purposes.
