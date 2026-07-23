import React, { useState, useRef, useEffect } from 'react';
import { ChatCircle, PaperPlaneTilt, Robot, X, Star, Check } from '@phosphor-icons/react';
import { ALGOLIA_APP_ID, ALGOLIA_SEARCH_API_KEY, ALGOLIA_AGENT_ID } from './algoliaClient';
import { trackChatProductClick } from './algoliaInsights';

/* ============================================================================
 * Algolia Agent Studio — Chat Widget
 * ----------------------------------------------------------------------------
 * This is a reference implementation of a conversational shopping-assistant
 * widget backed by Algolia Agent Studio (https://www.algolia.com/products/agent-studio).
 *
 * What it does:
 *  1. Accepts a "page context" (product / search / category / default) from
 *     the host app, computed from its own routing/data, so the assistant can
 *     greet the shopper with something relevant.
 *  2. When on a product page, takes the product data the host app *already
 *     has loaded* (passed in via `context.product`) and injects a structured
 *     summary of it into the user's message, so the agent can answer
 *     questions ("does this pair well with fish?") without the backend
 *     needing extra plumbing. Note: this widget never queries Algolia
 *     directly itself — see NOTES.md section 1 for why.
 *  3. Calls the Agent Studio completions endpoint directly from the browser
 *     with a search-only API key.
 *  4. Renders the agent's text reply plus any product hits the agent
 *     returned via its own `algolia_search_index` tool call (configured in
 *     Agent Studio, not by this widget).
 *
 * See NOTES.md at the repo root for integration gotchas discovered while
 * building this (response-shape quirks, required key permissions, etc).
 *
 * Sections marked "CUSTOMIZE" below are the ones you'll most likely need to
 * change to fit your own catalog / routes / branding.
 * ==========================================================================*/

// ---------------------------------------------------------------------------
// CUSTOMIZE: branding & copy
// ---------------------------------------------------------------------------
const WIDGET_TITLE = 'Shopping Assistant';
const WIDGET_SUBTITLE = 'Personalized recommendations, powered by Algolia';
const BRAND_COLOR_FROM = '#4B164C';
const BRAND_COLOR_TO = '#6B2C6B';

const LANGUAGES = {
  en: { code: 'en', name: 'English', flag: '🇬🇧' },
  fr: { code: 'fr', name: 'Français', flag: '🇫🇷' },
  es: { code: 'es', name: 'Español', flag: '🇪🇸' },
};

// ---------------------------------------------------------------------------
// CUSTOMIZE: context-aware welcome messages
// Keys must match the `type` values produced by `usePageContext` (see App.js).
// ---------------------------------------------------------------------------
const getWelcomeMessage = (context, language) => {
  const messages = {
    en: {
      product: (name) =>
        `Hi! I see you're viewing ${name}. I can suggest similar products, compare options, or answer any questions about it.`,
      search: (query) =>
        query
          ? `Hi! You're searching for "${query}". I can help refine your search or suggest alternatives.`
          : `Hi! I can help you find what you're looking for. What do you need today?`,
      category: (name) =>
        `Hi! You're browsing ${name}. I can help you navigate this category or answer questions about specific items.`,
      default: `Hi! I'm your shopping assistant. How can I help you find the right product today?`,
    },
    fr: {
      product: (name) =>
        `Bonjour ! Je vois que vous consultez ${name}. Je peux vous suggérer des produits similaires ou répondre à vos questions.`,
      search: (query) =>
        query
          ? `Bonjour ! Vous recherchez "${query}". Je peux vous aider à affiner votre recherche.`
          : `Bonjour ! Je peux vous aider à trouver ce que vous cherchez. Que recherchez-vous aujourd'hui ?`,
      category: (name) => `Bonjour ! Vous explorez ${name}. Je peux vous guider dans cette catégorie.`,
      default: `Bonjour ! Je suis votre assistant d'achat. Comment puis-je vous aider aujourd'hui ?`,
    },
    es: {
      product: (name) => `¡Hola! Veo que estás viendo ${name}. Puedo sugerirte productos similares o responder tus preguntas.`,
      search: (query) =>
        query
          ? `¡Hola! Estás buscando "${query}". Puedo ayudarte a refinar tu búsqueda.`
          : `¡Hola! Puedo ayudarte a encontrar lo que buscas. ¿Qué necesitas hoy?`,
      category: (name) => `¡Hola! Estás explorando ${name}. Puedo guiarte en esta categoría.`,
      default: `¡Hola! Soy tu asistente de compras. ¿Cómo puedo ayudarte hoy?`,
    },
  };

  const langMessages = messages[language] || messages.en;

  const productName = context.product?.name || context.label;
  if (context.type === 'product' && productName) return langMessages.product(productName);
  if (context.type === 'search') return langMessages.search(context.query);
  if (context.type === 'category' && context.label) return langMessages.category(context.label);
  return langMessages.default;
};

// ---------------------------------------------------------------------------
// CUSTOMIZE: map a raw Algolia product record to the plain-text summary that
// gets prepended to the user's message. Adjust the field names to match your
// index schema (this uses generic e-commerce field names as a starting point).
// ---------------------------------------------------------------------------
function buildProductContextText(product, language) {
  const lines = [
    `Name: ${product.name || 'Unknown'}`,
    product.brand ? `Brand: ${product.brand}` : '',
    product.category ? `Category: ${product.category}` : '',
    typeof product.price === 'number' ? `Price: ${product.price}` : '',
    product.rating ? `Rating: ${product.rating}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const description = product.description ? String(product.description).replace(/<[^>]*>/g, '').substring(0, 500) : '';

  const templates = {
    en: `[Context: The user is viewing the product page for "${product.name}". Product information:\n\n${lines}${description ? '\n\nDescription: ' + description : ''}]\n\nUser question: `,
    fr: `[Contexte: L'utilisateur consulte la page produit "${product.name}". Informations du produit:\n\n${lines}${description ? '\n\nDescription: ' + description : ''}]\n\nQuestion de l'utilisateur: `,
    es: `[Contexto: El usuario está viendo la página del producto "${product.name}". Información del producto:\n\n${lines}${description ? '\n\nDescripción: ' + description : ''}]\n\nPregunta del usuario: `,
  };

  return templates[language] || templates.en;
}

// ---------------------------------------------------------------------------
// Small product card used to render hits the agent's search tool returned.
// CUSTOMIZE: field names / layout to match your catalog + design system.
// ---------------------------------------------------------------------------
const ProductCard = ({ product, onNavigate, searchIndex, queryID, position }) => {
  const imageUrl = product.image
    ? product.image.startsWith('http')
      ? product.image
      : `https:${product.image}`
    : null;
  const price = product.price;
  const rating = product.rating;

  const handleClick = () => {
    // Fire-and-forget: don't block navigation on the Insights call.
    // index/queryID come from the tool call's own response (see
    // extractAgentResponse), never from app config — see NOTES.md section 0.
    trackChatProductClick({ index: searchIndex, objectID: product.objectID, queryID, position });
    onNavigate?.(product);
  };

  return (
    <div
      onClick={handleClick}
      style={{
        background: '#fff',
        borderRadius: 12,
        padding: 12,
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        border: '1px solid #e0e0e0',
        cursor: onNavigate ? 'pointer' : 'default',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        minWidth: 140,
        maxWidth: 180,
      }}
    >
      <div
        style={{
          width: '100%',
          height: 120,
          borderRadius: 8,
          background: '#f8f6fa',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <Robot size={32} color={BRAND_COLOR_FROM} />
        )}
      </div>
      <h4
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: '#333',
          margin: 0,
          lineHeight: 1.3,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {product.name}
      </h4>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {typeof price === 'number' && (
          <span style={{ fontSize: 16, fontWeight: 700, color: BRAND_COLOR_FROM }}>${price.toFixed(2)}</span>
        )}
        {rating && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Star size={12} weight="fill" color={BRAND_COLOR_FROM} />
            <span style={{ fontSize: 11, color: BRAND_COLOR_FROM, fontWeight: 600 }}>{rating}</span>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * AgentChatWidget
 *
 * @param {object} props
 * @param {{type: string, label?: string, query?: string, product?: object}} props.context
 *   Page context describing what the shopper is currently looking at. Build
 *   this from your own router + data layer (see App.js / usePageContext.js
 *   for an example). When `type === 'product'`, pass the product record
 *   your page already fetched/rendered as `context.product` — the widget
 *   does not fetch it itself.
 * @param {(product: object) => void} [props.onNavigateToProduct]
 *   Called when the shopper clicks a recommended product card.
 */
export const AgentChatWidget = ({ context = { type: 'default' }, onNavigateToProduct }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState('en');
  const [includeProductContext, setIncludeProductContext] = useState(true);
  const messagesEndRef = useRef(null);
  const isInitializedRef = useRef(false);
  const previousLanguageRef = useRef(language);
  const previousContextRef = useRef(context);
  const requestInProgressRef = useRef(false);
  const messagesRef = useRef([]);

  // Product data comes straight from the host app via `context.product` —
  // no separate Algolia lookup here (see module docblock above / NOTES.md).
  const productData = context.type === 'product' ? context.product : null;

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Re-enable the "include product context" toggle whenever a new product
  // shows up (e.g. navigating from one product page to another).
  useEffect(() => {
    if (productData) setIncludeProductContext(true);
  }, [productData]);

  // Initialize the welcome message only once, the first time the panel opens.
  useEffect(() => {
    if (isOpen && !isInitializedRef.current) {
      setMessages([
        { id: 'welcome', role: 'assistant', content: getWelcomeMessage(context, language), timestamp: new Date() },
      ]);
      isInitializedRef.current = true;
      previousLanguageRef.current = language;
      previousContextRef.current = context;
    } else if (!isOpen) {
      isInitializedRef.current = false;
    }
  }, [isOpen, context, language]);

  // Refresh (only) the welcome message if language or context change mid-conversation.
  useEffect(() => {
    if (!isOpen || !isInitializedRef.current) return;
    const languageChanged = previousLanguageRef.current !== language;
    const contextChanged = JSON.stringify(previousContextRef.current) !== JSON.stringify(context);
    if (!languageChanged && !contextChanged) return;

    const welcomeMessage = getWelcomeMessage(context, language);
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === 'welcome');
      if (idx === -1) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx], content: welcomeMessage };
      return updated;
    });
    previousLanguageRef.current = language;
    previousContextRef.current = context;
  }, [isOpen, language, context]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading || requestInProgressRef.current) return;

    requestInProgressRef.current = true;
    setIsLoading(true);

    const userMessage = { id: `user-${Date.now()}`, role: 'user', content: inputValue.trim(), timestamp: new Date() };
    setInputValue('');
    setMessages((prev) => [...prev, userMessage]);

    const allMessages = [...(messagesRef.current || []), userMessage];

    // Build the Agent Studio "ai-sdk-5" compatible message list. See NOTES.md
    // for why we use `parts: [{ text }]` instead of a plain `content` string.
    const conversationMessages = allMessages
      .filter((msg) => msg && msg.id !== 'welcome' && !msg.isError)
      .map((msg, index, array) => {
        const isLastUserMessage = msg.role === 'user' && index === array.length - 1;
        const shouldInjectProductContext = isLastUserMessage && includeProductContext && productData;

        const text = shouldInjectProductContext
          ? buildProductContextText(productData, language) + msg.content
          : msg.content || '';

        return { role: msg.role === 'user' ? 'user' : 'assistant', parts: [{ text }] };
      });

    try {
      // ------------------------------------------------------------------
      // Core Agent Studio call. `stream=false` keeps this example simple;
      // set it to `true` and switch to an SSE reader for token-by-token
      // rendering. See NOTES.md for both options.
      // ------------------------------------------------------------------
      const response = await fetch(
        `https://${ALGOLIA_APP_ID}.algolia.net/agent-studio/1/agents/${ALGOLIA_AGENT_ID}/completions?stream=false&compatibilityMode=ai-sdk-5`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Algolia-API-Key': ALGOLIA_SEARCH_API_KEY,
            'X-Algolia-Application-Id': ALGOLIA_APP_ID,
          },
          body: JSON.stringify({ messages: conversationMessages }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Agent Studio API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      const { text: assistantContent, products, searchIndex, queryID } = extractAgentResponse(data, language);

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: assistantContent,
          products: products.length > 0 ? products : undefined,
          // Carried along purely so a product-card click can be attributed
          // to the search that produced it (see algoliaInsights.js).
          searchIndex,
          queryID,
          timestamp: new Date(),
        },
      ]);
    } catch (error) {
      console.error('[AgentChatWidget] Error sending message:', error);
      const errorMessages = {
        en: "I'm experiencing a technical difficulty. Please try again in a moment.",
        fr: 'Je rencontre une difficulté technique. Veuillez réessayer dans un instant.',
        es: 'Estoy experimentando una dificultad técnica. Por favor, inténtalo de nuevo en un momento.',
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: errorMessages[language] || errorMessages.en,
          timestamp: new Date(),
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
      requestInProgressRef.current = false;
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleLanguageChange = (newLanguage) => {
    setLanguage(newLanguage);
    const welcomeMessage = getWelcomeMessage(context, newLanguage);
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === 'welcome');
      if (idx === -1) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx], content: welcomeMessage };
      return updated;
    });
  };

  return (
    <>
      <style>{`@keyframes agent-chat-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>

      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open chat assistant"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})`,
            border: 'none',
            boxShadow: `0 8px 24px ${BRAND_COLOR_FROM}66`,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <Robot size={32} color="#fff" weight="fill" />
        </button>
      )}

      {isOpen && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            width: '420px',
            maxWidth: 'calc(100vw - 48px)',
            height: '600px',
            maxHeight: 'calc(100vh - 48px)',
            background: '#fff',
            borderRadius: 24,
            boxShadow: `0 16px 48px ${BRAND_COLOR_FROM}4d`,
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1001,
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              background: `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})`,
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
              <div style={{ background: 'rgba(255,255,255,0.2)', borderRadius: 12, padding: 8, display: 'flex' }}>
                <Robot size={24} color="#fff" weight="fill" />
              </div>
              <div>
                <h3 style={{ fontSize: 18, color: '#fff', fontWeight: 700, margin: 0, marginBottom: 4 }}>{WIDGET_TITLE}</h3>
                <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.9)', margin: 0 }}>{WIDGET_SUBTITLE}</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.15)', borderRadius: 8, padding: 4 }}>
              {Object.values(LANGUAGES).map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => handleLanguageChange(lang.code)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: 'none',
                    background: language === lang.code ? 'rgba(255,255,255,0.3)' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <span>{lang.flag}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close chat assistant"
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: 'none',
                borderRadius: 8,
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={18} color="#fff" />
            </button>
          </div>

          {/* Body */}
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', background: '#fff' }}>
            {context.type === 'product' && (productData || context.label) && (
              <div
                style={{
                  padding: '12px 20px',
                  background: '#f8f6fa',
                  borderBottom: `1px solid ${BRAND_COLOR_FROM}1a`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: BRAND_COLOR_FROM }}>Product context:</div>
                  <div style={{ fontSize: 12, color: '#666', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {productData?.name || context.label}
                  </div>
                </div>
                <button
                  onClick={() => setIncludeProductContext(!includeProductContext)}
                  style={{
                    background: includeProductContext ? `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})` : '#e0e0e0',
                    border: 'none',
                    borderRadius: 8,
                    padding: '6px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    fontSize: 11,
                    fontWeight: 600,
                    color: includeProductContext ? '#fff' : '#666',
                  }}
                >
                  {includeProductContext && <Check size={14} weight="bold" />}
                  <span>{includeProductContext ? 'On' : 'Off'}</span>
                </button>
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} onNavigateToProduct={onNavigateToProduct} />
              ))}
              {isLoading && <TypingIndicator />}
              <div ref={messagesEndRef} />
            </div>

            <div
              style={{
                borderTop: `1px solid ${BRAND_COLOR_FROM}1a`,
                padding: 16,
                display: 'flex',
                gap: 12,
                alignItems: 'flex-end',
              }}
            >
              <textarea
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask your question..."
                disabled={isLoading}
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: `2px solid ${BRAND_COLOR_FROM}33`,
                  fontSize: 14,
                  fontFamily: 'inherit',
                  resize: 'none',
                  minHeight: 40,
                  maxHeight: 100,
                  outline: 'none',
                }}
              />
              <button
                onClick={sendMessage}
                disabled={!inputValue.trim() || isLoading}
                style={{
                  background: isLoading || !inputValue.trim() ? '#ccc' : `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})`,
                  border: 'none',
                  borderRadius: 12,
                  width: 40,
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isLoading || !inputValue.trim() ? 'not-allowed' : 'pointer',
                  flexShrink: 0,
                }}
              >
                {isLoading ? <Spinner /> : <PaperPlaneTilt size={18} color="#fff" weight="fill" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Response parsing — see NOTES.md for details on why several shapes are
// handled here (the API has returned different shapes across versions/modes).
//
// Verified against a live agent (see NOTES.md section 0): each
// `tool-algolia_search_index` part's `input.index` is the actual index that
// specific call hit (an agent can be configured with several — it's not a
// single fixed value), and `output.queryID` ties it to that search for
// proper Insights click attribution. Both are read straight off the
// response; nothing about the index is ever configured client-side.
// ---------------------------------------------------------------------------
function extractAgentResponse(data, language) {
  let text = '';
  let products = [];
  let searchIndex;
  let queryID;

  if (data.parts && Array.isArray(data.parts)) {
    const textPart = data.parts.find((part) => part.type === 'text' && part.text);
    if (textPart) text = textPart.text;

    const toolCallPart = data.parts.find(
      (part) => part.type === 'tool-algolia_search_index' && part.output && part.output.hits
    );
    if (toolCallPart) {
      products = toolCallPart.output.hits.slice(0, 5);
      searchIndex = toolCallPart.input?.index;
      queryID = toolCallPart.output?.queryID;
    }
  } else if (data.candidates?.[0]?.content) {
    const content = data.candidates[0].content;
    if (Array.isArray(content.parts)) {
      const textPart = content.parts.find((p) => p.type === 'text' && p.text);
      text = textPart ? textPart.text : content.parts[0]?.text || '';
    } else if (typeof content === 'string') {
      text = content;
    }
  } else if (data.message) {
    text = data.message;
  } else if (data.answer) {
    text = data.answer;
  } else if (data.response) {
    text = data.response;
  } else if (typeof data === 'string') {
    text = data;
  }

  if (!text) {
    const fallback = {
      en: "I'm sorry, I couldn't process your request. Could you rephrase?",
      fr: "Je suis désolé, je n'ai pas pu traiter votre demande. Pouvez-vous reformuler ?",
      es: 'Lo siento, no pude procesar tu solicitud. ¿Podrías reformular?',
    };
    text = fallback[language] || fallback.en;
  }

  return { text, products, searchIndex, queryID };
}

function MessageBubble({ message, onNavigateToProduct }) {
  const hasProducts = message.products && message.products.length > 0;
  let displayContent = message.content;
  let showFullText = true;

  // If the agent returned product hits, trim the reply to the intro text so
  // we don't duplicate the list the product cards already show.
  if (hasProducts && message.content) {
    const hasListPattern = /\n\d+\.\s|\n•\s|\n-\s/.test(message.content);
    if (hasListPattern) {
      const paragraphs = message.content.split(/\n\n+/);
      const intro = [];
      for (const para of paragraphs) {
        if (/\n\d+\.\s|\n•\s|\n-\s/.test(para)) break;
        intro.push(para);
      }
      if (intro.length > 0) {
        displayContent = intro.join('\n\n');
        showFullText = false;
      }
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start' }}>
      {message.role === 'assistant' && <Avatar />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: hasProducts ? 16 : 0, maxWidth: '80%' }}>
        <div
          style={{
            background: message.role === 'user' ? `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})` : message.isError ? '#fee' : '#f8f6fa',
            color: message.role === 'user' ? '#fff' : message.isError ? '#c33' : '#333',
            padding: '12px 16px',
            borderRadius: message.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
            fontSize: 14,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordWrap: 'break-word',
          }}
        >
          {displayContent}
          {hasProducts && !showFullText && (
            <div style={{ marginTop: 8, fontSize: 12, fontStyle: 'italic', opacity: 0.7 }}>→ See recommended products below</div>
          )}
        </div>

        {hasProducts && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: BRAND_COLOR_FROM, paddingLeft: 4 }}>Recommended products:</div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {message.products.map((product, i) => (
                <ProductCard
                  key={product.objectID}
                  product={product}
                  onNavigate={onNavigateToProduct}
                  searchIndex={message.searchIndex}
                  queryID={message.queryID}
                  position={i + 1}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      {message.role === 'user' && (
        <div style={{ background: `linear-gradient(135deg, ${BRAND_COLOR_TO}, #8B4C8B)`, borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <ChatCircle size={18} color="#fff" weight="fill" />
        </div>
      )}
    </div>
  );
}

function Avatar() {
  return (
    <div style={{ background: `linear-gradient(135deg, ${BRAND_COLOR_FROM}, ${BRAND_COLOR_TO})`, borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <Robot size={18} color="#fff" weight="fill" />
    </div>
  );
}

function Spinner() {
  return <div style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'agent-chat-spin 0.8s linear infinite' }} />;
}

function TypingIndicator() {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
      <Avatar />
      <div style={{ background: '#f8f6fa', padding: '12px 16px', borderRadius: '16px 16px 16px 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 18, height: 18, border: `2px solid ${BRAND_COLOR_FROM}33`, borderTop: `2px solid ${BRAND_COLOR_FROM}`, borderRadius: '50%', animation: 'agent-chat-spin 0.8s linear infinite' }} />
        <span style={{ fontSize: 14, color: '#666' }}>Thinking...</span>
      </div>
    </div>
  );
}
