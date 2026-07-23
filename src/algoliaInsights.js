import { ALGOLIA_APP_ID, ALGOLIA_SEARCH_API_KEY } from './algoliaClient';

/* ============================================================================
 * Minimal Algolia Insights client
 * ----------------------------------------------------------------------------
 * Used to send a `click` event when the shopper clicks a product card that
 * the agent recommended in the chat. This is intentionally tiny — just
 * enough to attribute chat-driven product clicks in Algolia analytics.
 *
 * Why this needs an index name (and the earlier "no index needed" note
 * doesn't contradict it): the Algolia Insights REST API requires every
 * event to specify which `index` the `objectIDs` belong to, purely for
 * attribution/analytics aggregation. That's unrelated to which index the
 * *agent's* search tool is configured with in Agent Studio — it just needs
 * to be the same underlying product index, since that's where the
 * objectIDs the agent returned actually live. See NOTES.md section 0 for
 * the full explanation.
 * ==========================================================================*/

function getUserToken() {
  let userToken = localStorage.getItem('algolia_user_token');
  if (!userToken) {
    userToken = 'user-' + Math.random().toString(36).slice(2, 11);
    localStorage.setItem('algolia_user_token', userToken);
  }
  return userToken;
}

async function sendEvent(eventType, eventData) {
  const event = {
    eventType,
    eventName: eventData.eventName,
    index: eventData.index,
    userToken: getUserToken(),
    objectIDs: eventData.objectIDs,
    timestamp: Date.now(),
  };

  try {
    const response = await fetch('https://insights.algolia.io/1/events', {
      method: 'POST',
      headers: {
        'X-Algolia-API-Key': ALGOLIA_SEARCH_API_KEY,
        'X-Algolia-Application-Id': ALGOLIA_APP_ID,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events: [event] }),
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
 * No `queryID` here — Agent Studio tool-call results aren't a regular
 * search response, so there's nothing to attribute this click back to
 * beyond the index + objectID.
 */
export function trackChatProductClick(indexName, objectID) {
  if (!indexName || !objectID) return;
  sendEvent('click', {
    eventName: 'Chat Product Click',
    index: indexName,
    objectIDs: [objectID],
  });
}
