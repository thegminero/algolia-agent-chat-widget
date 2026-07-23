import React from 'react';
import { Routes, Route, Link, useNavigate, useParams } from 'react-router-dom';
import { AgentChatWidget } from './AgentChatWidget';
import { usePageContext } from './usePageContext';
import { DEMO_PRODUCTS } from './demoProducts';

/* ============================================================================
 * Demo shell
 * ----------------------------------------------------------------------------
 * This app exists only to demonstrate the AgentChatWidget in a few different
 * page contexts (home / search / category / product). It is deliberately
 * minimal — swap these pages for your real app, keeping the same pattern:
 * compute a `context` object per page and pass it to <AgentChatWidget />.
 * ==========================================================================*/

function Page({ title, children }) {
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '48px 24px' }}>
      <nav style={{ marginBottom: 32, display: 'flex', gap: 16, fontSize: 14 }}>
        <Link to="/">Home</Link>
        <Link to="/search?query=headphones">Search demo</Link>
        <Link to="/category/audio">Category demo</Link>
        <Link to="/product/demo-product-1">Product demo</Link>
      </nav>
      <h1 style={{ fontSize: 28, marginBottom: 12 }}>{title}</h1>
      {children}
    </div>
  );
}

function HomePage() {
  return (
    <Page title="Algolia Agent Studio — Chat Widget Demo">
      <p>
        This is a minimal, runnable example of a chat widget backed by{' '}
        <a href="https://www.algolia.com/products/agent-studio" target="_blank" rel="noreferrer">
          Algolia Agent Studio
        </a>
        . Open the chat bubble in the bottom-right corner to try it, then
        browse the links above to see how the assistant's greeting adapts to
        the current page.
      </p>
      <p>
        Before it will actually respond, fill in <code>.env</code> (copy from{' '}
        <code>.env.example</code>) with your Algolia App ID, a search-only API
        key, your Agent Studio agent ID, and your product index name. See{' '}
        <code>README.md</code> for setup and <code>NOTES.md</code> for
        integration gotchas.
      </p>
    </Page>
  );
}

function SearchPage() {
  return (
    <Page title="Search results (demo)">
      <p>Imagine search results for “headphones” here. The assistant knows you're searching.</p>
    </Page>
  );
}

function CategoryPage() {
  return (
    <Page title="Category: audio (demo)">
      <p>Imagine a category listing here. The assistant knows which category you're browsing.</p>
    </Page>
  );
}

function ProductPage() {
  const { productId } = useParams();
  const product = DEMO_PRODUCTS[productId];

  return (
    <Page title="Product page (demo)">
      {product ? (
        <>
          <p>
            This stands in for a real product detail page. It already has{' '}
            <strong>{product.name}</strong> loaded (from{' '}
            <code>demoProducts.js</code> here — from Algolia/your API in a
            real app) — that same object is what gets passed to{' '}
            <code>&lt;AgentChatWidget context=&#123;&#123; type: 'product', product &#125;&#125; /&gt;</code>,
            so the widget never needs to look anything up itself.
          </p>
          <p style={{ color: '#666' }}>
            {product.brand} · ${product.price.toFixed(2)} · ⭐ {product.rating}
          </p>
        </>
      ) : (
        <p>Unknown demo product "{productId}". Try /product/demo-product-1.</p>
      )}
    </Page>
  );
}

export default function App() {
  const context = usePageContext(DEMO_PRODUCTS);
  const navigate = useNavigate();

  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/category/:categoryName" element={<CategoryPage />} />
        <Route path="/product/:productId" element={<ProductPage />} />
      </Routes>

      <AgentChatWidget
        context={context}
        onNavigateToProduct={(product) => navigate(`/product/${product.objectID}`)}
      />
    </>
  );
}
