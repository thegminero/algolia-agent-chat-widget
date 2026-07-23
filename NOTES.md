# Working insights — building on Algolia Agent Studio

Notes gathered while building and hardening a browser-based chat widget
against the Agent Studio completions API. Not official docs — verify against
current Algolia documentation, but these are the things that actually bit us
in practice.

## 0. There is no "index" config in this app — and that's not a simplification, it's required

An earlier draft of this reference implementation had a
`REACT_APP_ALGOLIA_PRODUCT_INDEX` env var. **That was wrong, not just
unnecessary**, and it's worth explaining why in detail since it's a natural
thing to reach for.

**The agent isn't tied to one index.** Per Algolia's docs
([Algolia Search tool](https://www.algolia.com/doc/guides/algolia-ai/agent-studio/how-to/tools/algolia-search)),
the `algolia_search_index` tool on an agent can be configured with **up to
10 indices** at once, each with its own description; the agent (an LLM)
picks whichever index fits the user's query at request time. Which
indices are attached, and how many, is entirely an Agent Studio dashboard
config that can change at any time — there is no single index name that's
stable enough to hardcode or mirror in a client-side env var. If you did
hardcode one, you'd not only have a maintenance-duplication problem (keep
two configs in sync forever), you'd be *wrong* the moment the agent uses a
second or third index, or the dashboard config changes and nobody updates
the env var.

**The completions response already tells you which index was actually
used — no config needed.** Verified directly against a live agent while
building this (`curl` against the real `/completions` endpoint, response
trimmed):

```json
{
  "parts": [
    {
      "type": "tool-algolia_search_index",
      "input": {
        "index": "saq_products",
        "query": "vin rouge",
        "number_of_results": 3,
        "facet_filters": [["attributes.couleur:Rouge", "..."]]
      },
      "output": {
        "hits": [{ "objectID": "14790584", "name": "...", "...": "..." }],
        "nbHits": 3,
        "queryID": "..."
      }
    }
  ]
}
```

Every tool call carries its own `input.index` (which of the agent's
configured indices it actually hit *this time*) and `output.queryID` (ties
results back to that specific search, needed for proper click attribution —
average click position, click-through rate, etc.). `extractAgentResponse()`
in `AgentChatWidget.js` reads both straight off this response and threads
them through to `algoliaInsights.js` when a product card is clicked. This
is strictly more correct than a hardcoded/env-configured index would ever
be, and requires zero app-level config.

**The general lesson:** if a client app talking to an agent (or any
LLM-orchestrated tool-use system) seems to need to know which
index/table/datasource the agent used, check the tool-call response first
— well-designed agent APIs surface that per-call, precisely because the
agent (not the client) decides it dynamically.

Separately, any product data the widget needs for the **current page** (to
build the "product context" it prepends to the user's message) is passed
in as a prop (`context.product`) by the host app, which already has that
data loaded to render the page — the widget never issues its own product
lookup either.

## 1. Endpoint & auth

```
POST https://<APP_ID>.algolia.net/agent-studio/1/agents/<AGENT_ID>/completions?stream=false&compatibilityMode=ai-sdk-5
Headers:
  X-Algolia-API-Key: <search-only key>
  X-Algolia-Application-Id: <app id>
```

- The **agent must be Published/Active** in Agent Studio. A draft/unpublished
  agent returns errors that aren't always obvious about the root cause —
  check publish status first when debugging "it just doesn't work".
- The API key needs **Agent Studio permissions** in addition to normal
  `search` ACL. A key that only has `search` will fail with an
  authorization error even though it works fine for regular Algolia search
  calls.
- Double-check the **Agent ID** in Agent Studio > your agent > Settings —
  it's easy to confuse with the index name or application ID at a glance.

## 2. Request shape

- We send messages as `{ role: 'user' | 'assistant', parts: [{ text }] }`,
  **not** `{ role, content }`. `compatibilityMode=ai-sdk-5` expects the
  Vercel AI SDK v5 message shape (`parts` array), not the older plain
  `content` string. If you send `content` instead of `parts`, you may get a
  response that silently ignores conversation history.
- The full conversation history is sent on every request — Agent Studio's
  completions endpoint here is stateless per-call (no server-side session ID
  in this flow). If your conversation grows very long, you'll want to trim
  or summarize older turns client-side to control token usage/latency.

## 3. Response shape is not fully stable — defend against multiple shapes

In practice we've seen more than one response shape depending on API
version / compatibility mode, so the parsing code checks, in order:

1. `data.parts` (array) — the primary shape under `ai-sdk-5` mode. Look for
   a `{ type: 'text', text }` part for the reply, and a
   `{ type: 'tool-algolia_search_index', output: { hits } }` part for any
   product results the agent's search tool call returned.
2. `data.candidates[0].content` — an alternate/legacy shape.
3. Plain `data.message` / `data.answer` / `data.response` / a raw string —
   defensive fallbacks.

**Recommendation:** keep this defensive multi-shape parsing (see
`extractAgentResponse()` in `AgentChatWidget.js`) rather than assuming one
fixed shape — it has changed on us before, and a hard assumption means the
chat silently "breaks" (empty replies) instead of failing loudly.

## 4. Product results come from the agent's tool call, not a separate search

When the agent decides a query needs product results, it invokes its
configured `algolia_search_index` tool itself (server-side) and the hits
come back embedded in the completion response (`part.output.hits`) — the
widget does **not** issue its own search for this. This means:

- The **quality of returned products depends entirely on the agent's tool
  configuration** in Agent Studio (which index, which attributes are
  searchable/exposed to the tool, any tool-level filters). Debugging "bad"
  product recommendations often means going back to the Agent Studio tool
  config, not the client code.
- We cap displayed products at 5 (`.slice(0, 5)`) purely for UI reasons —
  the API may return more.

## 5. Injecting page/product context

- Rather than a separate "system message" or a backend session, we prepend
  a plain-text `[Context: ...]\n\n` block directly onto the **last user
  message** before sending. This worked reliably and keeps everything
  client-side/stateless. It does mean the context block counts toward
  token usage on every message where it's included — we gate it behind a
  visible on/off toggle in the UI so it's not silently doubling payload
  size on every turn once the user has moved past the intro question.
- The product object itself comes in as a prop (`context.product`) from
  whatever page-level data the host app already fetched to render the page
  — the widget does not re-fetch it via its own Algolia search call. This
  avoids a whole class of duplicate-config problems (see section 0) and
  means the "product context" text is only ever built from real,
  already-rendered product data, not from anything a URL/route param could
  directly inject.

## 6. UI/response handling quirks

- When the agent returns both prose *and* an enumerated list of products
  (e.g. "Here are some great options: 1. ... 2. ..."), we detected this
  scenario is very common and collapsed the redundant text list in favor of
  the product cards (which look better and are clickable) — see the
  paragraph-splitting logic in `MessageBubble`. Without this, replies look
  duplicated (text list + cards showing the same products).
- Debounce/guard against double-submits: we track `requestInProgressRef` in
  addition to the `isLoading` state because fast double-Enter or double-click
  could otherwise fire two completions calls before React re-renders the
  disabled button state.

## 7. Streaming

This example uses `stream=false` for simplicity (one request → one JSON
response). Agent Studio also supports `stream=true` with an SSE-style
response for token-by-token rendering — worth adopting if perceived latency
on longer answers becomes a UX issue; it requires switching the fetch call to
read `response.body` as a stream and parsing incremental chunks instead of a
single `response.json()`.

## 8. Things we'd still want to test/harden before production

- Rate limiting / retry behavior on 429s from the completions endpoint.
- Server-side proxying of the request (instead of calling
  `*.algolia.net` directly from the browser) if you want to hide the agent
  ID or add your own rate limiting / abuse protection — the search-only key
  is safe to expose client-side by design, but you may still want a proxy
  for other reasons (logging, caching, moderation).
- Content moderation / guardrails on user input before it reaches the agent.
