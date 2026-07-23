import React from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import { AgentChatWidget } from './AgentChatWidget';
import { usePageContext } from './usePageContext';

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
  return (
    <Page title="Product page (demo)">
      <p>
        Imagine a real product detail page here. The widget will try to fetch{' '}
        <code>objectID: demo-product-1</code> from your configured product
        index to build product context — replace with a real objectID from
        your own index to see it in action.
      </p>
    </Page>
  );
}

export default function App() {
  const context = usePageContext();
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
