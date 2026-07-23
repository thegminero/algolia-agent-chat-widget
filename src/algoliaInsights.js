import { ALGOLIA_APP_ID, ALGOLIA_SEARCH_API_KEY } from './algoliaClient';

/* ============================================================================
 * Minimal Algolia Insights client
 * ----------------------------------------------------------------------------
 * Used to send a `click` event when the shopper clicks a product card that
 * the agent recommended in the chat.
 *
 * Where does the index/queryID come from? NOT from app config. Every
 * `algolia_search_index` tool call in the completions response already
 * tells you exactly which index it hit and includes a `queryID`:
 *
 *   part.input.index    -> e.g. "saq_products" (agent picked this one of
 *                           possibly several configured indices)
 *   part.output.queryID -> ties the click back to this specific search
 *
 * See NOTES.md section 0 for why this matters (an agent can be configured
 * with multiple indices, so there's no single fixed index name to hardcode
 * or put in an env var — verified against a live agent while building this).
 * ==========================================================================*/

function getUserToken() {
  let userToken = localStorage.getItem('algolia_user_token');
  if (!userToken) {
    userToken = 'user-' + Math.random().toString(36).slice(2, 11);
    localStorage.setItem('algolia_user_token', userToken);
  }
  return userToken;
}

async function sendEvent(event) {
  try {
    const response = await fetch('https://insights.algolia.io/1/events', {
      method: 'POST',
      headers: {
        'X-Algolia-API-Key': ALGOLIA_SEARCH_API_KEY,
        'X-Algolia-Application-Id': ALGOLIA_APP_ID,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events: [{ ...event, userToken: getUserToken(), timestamp: Date.now() }] }),
    });
    if (!response.ok) {
      console.error('[AgentChatWidget] Insights event failed:', response.status, await response.text());
    }
  } catch (error) {
    console.error('[AgentChatWidget] Failed to send Insights event:', error);
  }
}

/**
 * Fire a click event for a product the agent recommended in chat.
 *
 * @param {object} params
 * @param {string} params.index - from the tool call's `part.input.index`
 * @param {string} params.objectID
 * @param {string} [params.queryID] - from the tool call's `part.output.queryID`, if available
 * @param {number} [params.position] - 1-based position within that tool call's hits
 */
export function trackChatProductClick({ index, objectID, queryID, position }) {
  if (!index || !objectID) return;

  if (queryID && position) {
    // Proper search-attributed click: contributes to click-through rate,
    // average click position, etc. in Algolia's analytics.
    sendEvent({
      eventType: 'click',
      eventName: 'Chat Product Click',
      index,
      objectIDs: [objectID],
      positions: [position],
      queryID,
    });
  } else {
    // Fallback: still a valid click event, just not attributable to a
    // specific search (e.g. the agent answered without calling its search
    // tool, or an older/streamed response didn't surface a queryID).
    sendEvent({
      eventType: 'click',
      eventName: 'Chat Product Click',
      index,
      objectIDs: [objectID],
    });
  }
}
