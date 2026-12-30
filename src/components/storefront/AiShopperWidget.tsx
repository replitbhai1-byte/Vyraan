import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { formatINR } from '../../data/seed';
import { api } from '../../services/api';
import { ArtworkKey, StorefrontRoute } from '../../types';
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

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const STARTER_PROMPTS = [
  'Best in-stock products right now',
  'Show trending deals under ₹999',
  'Gift ideas under ₹2000',
  'Black casual outfit under ₹1500',
  'New arrivals on VYRAAN',
  'How do I pay with UPI QR or COD?',
  'Free shipping & delivery charges',
  'Return & replacement policy',
  'How can I track my order?',
  'Aaj ka sabse accha product dikhao',
];

const QUICK_STRIP_PROMPTS = [
  'Best sellers',
  'Under ₹999',
  'UPI & COD',
  'Shipping fee',
  'Return policy',
  'Track order',
  'New arrivals',
];

export function AiShopperWidget({
  onNavigate,
  onAddToCart,
}: {
  onNavigate: (route: StorefrontRoute) => void;
  onAddToCart: (productId: string, qty?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const scrollToEnd = () => {
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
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
              : 'VYRAAN AI assistant is unavailable right now.',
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

  return (
    <div className="fixed bottom-36 right-4 z-40 lg:bottom-22 lg:right-6">
      {open && (
        <div
          className="mb-3 flex h-[540px] max-h-[calc(100vh-11.5rem)] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-[#DCE4F0] bg-white shadow-[0_28px_70px_-20px_rgba(11,18,33,0.45)] animate-modal-pop"
          role="dialog"
          aria-label="VYRAAN AI Personal Shopper"
        >
          {/* Header */}
          <div className="flex items-start justify-between bg-[#0B1221] px-5 py-3.5 text-white">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563FF] to-[#00C8FF]">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#00C8FF]">
                  Instant VYRAAN Assistant
                </p>
                <h3 className="font-display text-base font-bold leading-tight">
                  Ask VYRAAN AI
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label="Start new chat"
                  title="New chat"
                  className="rounded-full p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Personal Shopper"
                className="rounded-full p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFD] p-4">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-3.5 text-xs leading-relaxed text-[#475569]">
                  Ask anything about <strong className="text-[#101828]">VYRAAN</strong> in English or
                  Hinglish — live products, prices, offers, UPI/COD, shipping, returns, or order
                  tracking.
                  <div className="mt-2 flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Private &amp; safe — answers only from public VYRAAN info.</span>
                  </div>
                </div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                  Try Asking
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void askAssistant(prompt)}
                      className="block w-full rounded-xl border border-[#DCE4F0] bg-white px-3 py-2 text-left text-xs font-medium text-[#101828] transition-colors hover:border-[#2563FF] hover:bg-[#F5F9FF] hover:text-[#2563FF]"
                    >
                      &ldquo;{prompt}&rdquo;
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
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#101828] text-white'
                        : msg.error
                          ? 'flex items-start gap-2 border border-rose-200 bg-rose-50 text-rose-900'
                          : 'border border-[#E6ECF5] bg-white text-[#1E293B]'
                    }`}
                  >
                    {msg.error && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />}
                    <span>{msg.text}</span>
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
                            className="h-14 w-14 shrink-0 rounded-lg bg-[#F5F8FC]"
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
                                {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpen(false);
                                  onNavigate({ view: 'product', productId: p.id });
                                }}
                                className="rounded-md border border-[#DCE4F0] px-2 py-0.5 text-[10px] font-semibold text-[#101828] hover:border-[#2563FF]"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                disabled={p.stock <= 0}
                                onClick={() => onAddToCart(p.id, 1)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#2563FF] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                              >
                                <ShoppingBag className="h-2.5 w-2.5" /> Add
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
                      onClick={() => {
                        setOpen(false);
                        onNavigate({ view: 'shop', query: msg.filterHint! });
                      }}
                      className="mt-1.5 text-[11px] font-semibold text-[#2563FF] hover:underline"
                    >
                      Open full catalog search for &ldquo;{msg.filterHint}&rdquo; →
                    </button>
                  )}

                  {msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void askAssistant(s)}
                          className="rounded-full border border-[#DCE4F0] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]"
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
                Searching VYRAAN...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Always-accessible quick prompts strip during chat */}
          {messages.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-[#EEF2F8] bg-[#F8FAFD] px-3 py-2 no-scrollbar">
              {QUICK_STRIP_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void askAssistant(q)}
                  className="shrink-0 rounded-full border border-[#DCE4F0] bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#475569] transition-colors hover:border-[#2563FF] hover:text-[#2563FF] disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form onSubmit={handleSubmit} className="border-t border-[#E6ECF5] bg-white p-3">
            {voiceNotice && (
              <p className="mb-1.5 px-1 text-[10.5px] font-medium text-[#2563FF]">{voiceNotice}</p>
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={listening ? 'Stop voice input' : 'Speak your request'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  listening
                    ? 'border-rose-300 bg-rose-50 text-rose-600'
                    : 'border-[#DCE4F0] bg-[#F5F8FC] text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask anything about VYRAAN..."
                className="h-9 flex-1 rounded-xl border border-[#DCE4F0] bg-[#F5F8FC] px-3 text-xs text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#101828] text-white transition-colors hover:bg-[#2563FF] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close AI Personal Shopper' : 'Open VYRAAN AI Personal Shopper'}
        className="flex h-12 items-center gap-2 rounded-full bg-[#0B1221] px-4 text-xs font-bold text-white shadow-[0_14px_30px_-8px_rgba(11,18,33,0.65)] transition-transform duration-200 hover:scale-105 hover:bg-[#1E293B]"
      >
        <Sparkles className="h-4 w-4 text-[#00C8FF]" />
        <span>Ask AI</span>
      </button>
    </div>
  );
}
