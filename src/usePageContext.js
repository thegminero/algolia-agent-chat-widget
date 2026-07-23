import { useLocation, useParams } from 'react-router-dom';

/**
 * Builds the `context` object the AgentChatWidget uses to greet the shopper
 * and to decide whether/what product data to fetch.
 *
 * CUSTOMIZE: this maps *this demo's* routes (/product/:id, /search,
 * /category/:name) to context types. Adapt the path matching to your own
 * app's routing structure — the shape the widget expects is just:
 *   { type: 'product' | 'search' | 'category' | 'default', ...extra fields }
 */
export function usePageContext() {
  const location = useLocation();
  const params = useParams();
  const path = location.pathname;
  const searchParams = new URLSearchParams(location.search);

  if (path.startsWith('/product/') && params.productId) {
    return { type: 'product', productId: params.productId };
  }

  if (path === '/search') {
    return { type: 'search', query: searchParams.get('query') || '' };
  }

  if (path.startsWith('/category/') && params.categoryName) {
    return { type: 'category', label: params.categoryName };
  }

  return { type: 'default' };
}
