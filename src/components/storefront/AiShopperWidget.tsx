import {
  AlertCircle,
  Check,
  Copy,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PackageSearch,
  RotateCcw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { formatINR } from '../../data/seed';
import { api } from '../../services/api';
import { ArtworkKey, StorefrontRoute, WebsiteSettings } from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';

interface MatchedProduct {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  brandName: string;
  price: number;
  mrp: number;
  stock: number;
  rating: number;
  image: string;
  artworkKey?: string;
  colors: string[];
  sizes: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  products?: MatchedProduct[];
  suggestions?: string[];
  filterHint?: string | null;
  error?: boolean;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const CHAT_STORAGE_KEY = 'vyraan_ai_chat_v2';

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const STARTER_PROMPTS = [
  "Men's collection dikhao",
  "Women's collection dikhao",
  'Accessories under ₹1500',
  'New arrivals on VYRAAN',
  'Sale & best deals right now',
  'UPI QR ya COD kaise pay kare?',
  'Free shipping & delivery charges',
  'Return & replacement policy',
  'How do I track my order?',
  'Aaj ka sabse accha product dikhao',
];

const QUICK_STRIP_PROMPTS = [
  'Men',
  'Women',
  'Clothing',
  'Accessories',
  'New arrivals',
  'Sale',
  'UPI & COD',
  'Shipping fee',
  'Track order',
  'Return policy',
];

export function AiShopperWidget({
  website,
  onNavigate,
  onAddToCart,
}: {
  website?: WebsiteSettings;
  onNavigate: (route: StorefrontRoute) => void;
  onAddToCart: (productId: string, qty?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(CHAT_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.slice(-20) : [];
    } catch {
      return [];
    }
  });

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const aiTitle = website?.askAiTitle?.trim() || 'Ask VYRAAN AI';
  const aiGreeting =
    website?.askAiGreeting?.trim() ||
    'Ask me in English or Hinglish for Men & Women outfits, accessories, prices, UPI/COD, shipping, returns, or order tracking.';
  const aiPlaceholder = website?.askAiPlaceholder?.trim() || 'Ask in English or Hinglish...';

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth < 1024) {
      document.body.style.overflow = 'hidden';
    }
    const timer = window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: 'auto' });
    }, 60);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (website?.askAiEnabled === false) return null;

  const scrollToEnd = () => {
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 45);
  };

  const askAssistant = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || loading) return;
    setInput('');
    setVoiceNotice('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: query,
    };
    const nextHistory = [...messages, userMsg]
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 380) }));

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    scrollToEnd();

    try {
      const res = await api.aiShopper(query, nextHistory);
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        products: res.products,
        suggestions: res.followUpSuggestions,
        filterHint: res.filterHint,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'VYRAAN AI assistant is unavailable right now. Please try again.',
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
      scrollToEnd();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askAssistant(input);
  };

  const handleResetChat = () => {
    if (loading) return;
    setMessages([]);
    setInput('');
    setVoiceNotice('');
    try {
      sessionStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
    inputRef.current?.focus();
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = (ev.results?.[0]?.[0]?.transcript || '').trim();
        if (transcript) {
          setVoiceNotice('');
          void askAssistant(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setVoiceNotice('Could not hear voice input. Check microphone permissions.');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setVoiceNotice('Listening... speak now');
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNotice('Could not start voice recognition.');
    }
  };

  const handleActionRoute = (route: StorefrontRoute) => {
    setOpen(false);
    onNavigate(route);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1221]/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {open && (
        <div
          className="fixed inset-x-0 bottom-0 z-[60] flex h-[84dvh] flex-col overflow-hidden rounded-t-3xl border border-[#DCE4F0] bg-white shadow-[0_28px_70px_-20px_rgba(11,18,33,0.5)] animate-sheet-up lg:inset-x-auto lg:bottom-22 lg:right-6 lg:h-[580px] lg:max-h-[calc(100vh-7.5rem)] lg:w-[400px] lg:rounded-3xl lg:animate-modal-pop"
          role="dialog"
          aria-label={aiTitle}
        >
          {/* Mobile grab bar */}
          <div className="flex justify-center bg-[#0B1221] pt-2 lg:hidden">
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </div>

          {/* Header */}
          <div className="flex items-start justify-between bg-[#0B1221] px-5 py-3.5 text-white">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563FF] to-[#00C8FF]">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#00C8FF]">
                  Instant Fashion Stylist
                </p>
                <h3 className="font-display text-base font-bold leading-tight">{aiTitle}</h3>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label="Start new chat"
                  title="New chat"
                  className="rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Personal Shopper"
                className="rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick shortcut pills */}
          <div className="flex items-center gap-2 border-b border-[#E6ECF5] bg-white px-4 py-2 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => handleActionRoute({ view: 'shop', gender: 'men' })}
              className="shrink-0 rounded-full border border-[#DCE4F0] px-2.5 py-1 text-[#101828] hover:border-[#101828]"
            >
              Men
            </button>
            <button
              type="button"
              onClick={() => handleActionRoute({ view: 'shop', gender: 'women' })}
              className="shrink-0 rounded-full border border-[#DCE4F0] px-2.5 py-1 text-[#101828] hover:border-[#101828]"
            >
              Women
            </button>
            <button
              type="button"
              onClick={() => handleActionRoute({ view: 'track-order' })}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE4F0] px-2.5 py-1 text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]"
            >
              <PackageSearch className="h-3 w-3" /> Track
            </button>
            <button
              type="button"
              onClick={() => handleActionRoute({ view: 'support' })}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE4F0] px-2.5 py-1 text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]"
            >
              <Headphones className="h-3 w-3" /> Help
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFD] p-4">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-3.5 text-xs leading-relaxed text-[#475569]">
                  {aiGreeting}
                  <div className="mt-2 flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Instant answers from live VYRAAN catalog &amp; policies.</span>
                  </div>
                </div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                  Frequently Asked
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void askAssistant(prompt)}
                      className="block w-full rounded-xl border border-[#DCE4F0] bg-white px-3 py-2.5 text-left text-xs font-medium text-[#101828] transition-colors hover:border-[#2563FF] hover:bg-[#F5F9FF] hover:text-[#2563FF]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#101828] text-white'
                        : msg.error
                          ? 'flex items-start gap-2 border border-rose-200 bg-rose-50 text-rose-900'
                          : 'border border-[#E6ECF5] bg-white text-[#1E293B]'
                    }`}
                  >
                    {msg.error && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />}
                    <div className="flex flex-col gap-1">
                      <span>{msg.text}</span>
                      {msg.role === 'assistant' && !msg.error && (
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          className="self-end inline-flex items-center gap-1 text-[10px] font-medium text-[#98A2B3] hover:text-[#101828]"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {msg.products && msg.products.length > 0 && (
                    <div className="mt-2 w-full space-y-2">
                      {msg.products.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-2.5 rounded-xl border border-[#E6ECF5] bg-white p-2 shadow-xs"
                        >
                          <ProductArtwork
                            src={p.image}
                            alt={p.name}
                            artworkKey={p.artworkKey as ArtworkKey | undefined}
                            className="h-16 w-16 shrink-0 rounded-lg bg-[#F5F8FC]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#101828]">{p.name}</p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                              <span className="font-mono-tabular font-bold text-[#101828]">
                                {formatINR(p.price)}
                              </span>
                              {p.mrp > p.price && (
                                <span className="font-mono-tabular text-[#98A2B3] line-through">
                                  {formatINR(p.mrp)}
                                </span>
                              )}
                              <span
                                className={`ml-auto text-[10px] font-semibold ${
                                  p.stock > 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {p.stock > 0 ? `${p.stock} left` : 'Sold out'}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleActionRoute({ view: 'product', productId: p.id })}
                                className="rounded-md border border-[#DCE4F0] px-2.5 py-1 text-[10.5px] font-semibold text-[#101828] hover:border-[#2563FF]"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                disabled={p.stock <= 0}
                                onClick={() => onAddToCart(p.id, 1)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#2563FF] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                              >
                                <ShoppingBag className="h-3 w-3" /> Add to Bag
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.filterHint && (
                    <button
                      type="button"
                      onClick={() => handleActionRoute({ view: 'shop', query: msg.filterHint! })}
                      className="mt-1.5 text-[11px] font-semibold text-[#2563FF] hover:underline"
                    >
                      Explore full catalog for &ldquo;{msg.filterHint}&rdquo; →
                    </button>
                  )}

                  {msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void askAssistant(s)}
                          className="rounded-full border border-[#DCE4F0] bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E6ECF5] bg-white px-3.5 py-2 text-xs text-[#475569]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563FF]" />
                Finding the best matches...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Always-accessible quick prompts strip */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#EEF2F8] bg-[#F8FAFD] px-3 py-2 no-scrollbar">
            {QUICK_STRIP_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void askAssistant(q)}
                className="shrink-0 rounded-full border border-[#DCE4F0] bg-white px-3 py-1 text-[11px] font-semibold text-[#475569] transition-colors hover:border-[#2563FF] hover:text-[#2563FF] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E6ECF5] bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
          >
            {voiceNotice && (
              <p className="mb-1.5 px-1 text-[10.5px] font-medium text-[#2563FF]">{voiceNotice}</p>
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={listening ? 'Stop voice input' : 'Speak your request'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  listening
                    ? 'border-rose-300 bg-rose-50 text-rose-600'
                    : 'border-[#DCE4F0] bg-[#F5F8FC] text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={aiPlaceholder}
                className="h-10 flex-1 rounded-xl border border-[#DCE4F0] bg-[#F5F8FC] px-3 text-xs text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none sm:text-[13px]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#101828] text-white transition-colors hover:bg-[#2563FF] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Floating launcher button — positioned cleanly above MobileBottomNav & SupportWidget */}
      {!open && (
        <div className="fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-22 lg:right-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Open ${aiTitle}`}
            className="flex h-11 items-center gap-2 rounded-full bg-[#0B1221] px-4 text-xs font-bold text-white shadow-[0_14px_30px_-8px_rgba(11,18,33,0.65)] transition-transform duration-200 hover:scale-105 hover:bg-[#1E293B] lg:h-12"
          >
            <Sparkles className="h-4 w-4 text-[#00C8FF]" />
            <span>Ask AI</span>
          </button>
        </div>
      )}
    </>
  );
}
