import { useLocation, useParams } from 'react-router-dom';

/**
 * Builds the `context` object the AgentChatWidget uses to greet the shopper
 * and to decide what product data (if any) to inject into the conversation.
 *
 * CUSTOMIZE: this maps *this demo's* routes (/product/:id, /search,
 * /category/:name) to context types. Adapt the path matching to your own
 * app's routing structure — the shape the widget expects is just:
 *   { type: 'product' | 'search' | 'category' | 'default', ...extra fields }
 *
 * Important: for `type: 'product'`, pass the actual product record as
 * `context.product` — whatever your product page already has in memory
 * (from its own data fetch). This hook takes a `products` lookup as a
 * stand-in for that; in a real app you'd likely get the product from a
 * loader/query hook local to the product page itself instead.
 */
export function usePageContext(products = {}) {
  const location = useLocation();
  const params = useParams();
  const path = location.pathname;
  const searchParams = new URLSearchParams(location.search);

  if (path.startsWith('/product/') && params.productId) {
    return { type: 'product', product: products[params.productId] };
  }

  if (path === '/search') {
    return { type: 'search', query: searchParams.get('query') || '' };
  }

  if (path.startsWith('/category/') && params.categoryName) {
    return { type: 'category', label: params.categoryName };
  }

  return { type: 'default' };
}
