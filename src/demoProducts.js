// Stand-in for "data your page already loaded". In a real app this would be
// whatever your product page already fetched (from Algolia, your own API,
// a CMS, etc.) to render the page — the chat widget just reuses it, it does
// not fetch anything itself.
export const DEMO_PRODUCTS = {
  'demo-product-1': {
    objectID: 'demo-product-1',
    name: 'Aurora Wireless Headphones',
    brand: 'Aurora Audio',
    category: 'Headphones',
    price: 179.99,
    rating: 4.6,
    image: null,
    description:
      'Over-ear wireless headphones with active noise cancellation, 30-hour battery life, and multipoint Bluetooth pairing.',
  },
};
