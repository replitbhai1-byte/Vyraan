import {
  AlertCircle,
  Check,
  Copy,
  Headphones,
  History,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  PackageSearch,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { formatINR } from '../../data/seed';
import { apiFetch, getOptionalIdToken } from '../../lib/firebase';
import { api } from '../../services/api';
import { ArtworkKey, StorefrontRoute, WebsiteSettings } from '../../types';
import { AiMarkdown } from '../ui/AiMarkdown';
import { BrandEmblem } from '../ui/BrandLogo';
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

interface SavedThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
  remote?: boolean;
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

const LOCAL_THREADS_KEY = 'vyraan_ask_ai_customer_threads_v3';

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
  "Women's clothing under ₹2,000",
  'Which shirts & sizes are in stock?',
  'Suggest matching accessories',
  'How can I track my order?',
  'What is the shipping & return policy?',
];

const QUICK_STRIP_PROMPTS = [
  'Men',
  'Women',
  'Accessories',
  'New arrivals',
  'Sale',
  'Size help',
  'UPI & COD',
  'Shipping fee',
  'My orders',
  'Returns',
];

function makeTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 44 ? `${clean.slice(0, 41)}...` : clean || 'New Chat';
}

function loadLocalThreads(): SavedThread[] {
  try {
    const raw = localStorage.getItem(LOCAL_THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveLocalThreads(threads: SavedThread[]) {
  try {
    localStorage.setItem(LOCAL_THREADS_KEY, JSON.stringify(threads.filter((t) => !t.remote).slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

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
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [threads, setThreads] = useState<SavedThread[]>(() => loadLocalThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const aiTitle = website?.askAiTitle?.trim() || 'VYRAAN Ask AI';
  const aiGreeting =
    website?.askAiGreeting?.trim() ||
    'Ask me in Hindi, Hinglish, or English about outfits, sizes, materials, prices, comparisons, shipping, returns, or your orders.';
  const aiPlaceholder = website?.askAiPlaceholder?.trim() || 'Ask in Hindi, Hinglish, or English…';

  const scrollToEnd = useCallback((instant = false) => {
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth' });
    }, 35);
  }, []);

  const refreshThreads = useCallback(async () => {
    const token = await getOptionalIdToken();
    setIsSignedIn(Boolean(token));
    const local = loadLocalThreads();
    if (!token) {
      setThreads(local);
      return;
    }
    try {
      const res = await apiFetch('/api/ai/conversations');
      if (!res.ok) {
        setThreads(local);
        return;
      }
      const data = await res.json();
      const remote: SavedThread[] = (Array.isArray(data.conversations) ? data.conversations : []).map(
        (c: { id: string; title: string; lastMessageAt?: string }) => ({
          id: c.id,
          title: c.title,
          updatedAt: c.lastMessageAt || new Date().toISOString(),
          messages: [],
          remote: true,
        })
      );
      setThreads(remote);
    } catch {
      setThreads(local);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refreshThreads();
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth < 1024 || expanded) {
      document.body.style.overflow = 'hidden';
    }
    scrollToEnd(true);
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, expanded, refreshThreads, scrollToEnd]);

  if (website?.askAiEnabled === false) return null;

  const persistLocalSnapshot = (id: string, msgs: ChatMessage[], firstPrompt?: string) => {
    const nextThread: SavedThread = {
      id,
      title: firstPrompt ? makeTitle(firstPrompt) : 'New Chat',
      updatedAt: new Date().toISOString(),
      messages: msgs.slice(-30),
      remote: false,
    };
    setThreads((prev) => {
      const existing = prev.find((t) => t.id === id);
      const merged = existing ? { ...existing, messages: nextThread.messages, updatedAt: nextThread.updatedAt } : nextThread;
      const updated = [merged, ...prev.filter((t) => t.id !== id)].slice(0, 20);
      saveLocalThreads(updated);
      return updated;
    });
  };

  const askAssistant = async (rawQuery: string, replaceLastAssistant = false) => {
    const query = rawQuery.trim();
    if (!query || streaming) return;
    setInput('');
    setVoiceNotice('');
    setStatusLabel('Checking live VYRAAN catalog…');

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: query };
    const botTempId = `a-${Date.now()}`;
    const baseHistory = replaceLastAssistant
      ? messages.slice(0, -1)
      : messages;

    const historyPayload = [...baseHistory, ...(replaceLastAssistant ? [] : [userMsg])]
      .filter((m) => !m.error)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.text.slice(0, 1200) }));

    if (replaceLastAssistant) {
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length > 0 && copy[copy.length - 1]!.role === 'assistant') copy.pop();
        return [...copy, { id: botTempId, role: 'assistant', text: '' }];
      });
    } else {
      setMessages((prev) => [...prev, userMsg, { id: botTempId, role: 'assistant', text: '' }]);
    }
    scrollToEnd();

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    let currentThreadId = activeThreadId;
    let streamText = '';
    let streamProducts: MatchedProduct[] = [];
    let isRemoteConv = false;

    try {
      const res = await apiFetch('/api/ai/shopper/stream', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: currentThreadId && currentThreadId.startsWith('conv-') ? currentThreadId : undefined,
          message: query,
          history: historyPayload,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        // Fallback to standard JSON endpoint if stream endpoint unavailable
        const fb = await api.aiShopper(
          query,
          historyPayload.map((h) => ({ role: h.role, text: h.content.slice(0, 380) }))
        );
        const finalMsgs: ChatMessage[] = [
          ...baseHistory,
          ...(replaceLastAssistant ? [] : [userMsg]),
          {
            id: botTempId,
            role: 'assistant',
            text: fb.reply,
            products: fb.products,
            suggestions: fb.followUpSuggestions,
            filterHint: fb.filterHint,
          },
        ];
        setMessages(finalMsgs);
        if (!isSignedIn) {
          const lid = currentThreadId || `local-${Date.now()}`;
          setActiveThreadId(lid);
          persistLocalSnapshot(lid, finalMsgs, query);
        }
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalSuggestions: string[] | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          let ev = 'message';
          let dataStr = '';
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) ev = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);
          if (ev === 'meta' && payload.conversation) {
            isRemoteConv = true;
            currentThreadId = payload.conversation.id;
            setActiveThreadId(payload.conversation.id);
          } else if (ev === 'status' && payload.label) {
            setStatusLabel(payload.label);
          } else if (ev === 'delta' && payload.text) {
            streamText += payload.text;
            setStatusLabel('');
            setMessages((prev) =>
              prev.map((m) => (m.id === botTempId ? { ...m, text: streamText } : m))
            );
            scrollToEnd(true);
          } else if (ev === 'products' && Array.isArray(payload.products)) {
            streamProducts = payload.products;
            setMessages((prev) =>
              prev.map((m) => (m.id === botTempId ? { ...m, products: streamProducts } : m))
            );
          } else if (ev === 'done') {
            streamText = payload.content || streamText;
            if (Array.isArray(payload.products)) streamProducts = payload.products;
            if (Array.isArray(payload.suggestions)) finalSuggestions = payload.suggestions;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botTempId
                  ? {
                      ...m,
                      id: payload.messageId || botTempId,
                      text: streamText,
                      products: streamProducts.length > 0 ? streamProducts : undefined,
                      suggestions: finalSuggestions,
                    }
                  : m
              )
            );
          } else if (ev === 'error') {
            throw new Error(payload.error || 'VYRAAN Ask AI could not respond.');
          }
        }
      }

      if (isRemoteConv) {
        void refreshThreads();
      } else {
        const lid = currentThreadId || `local-${Date.now()}`;
        setActiveThreadId(lid);
        const snapshot: ChatMessage[] = [
          ...baseHistory,
          ...(replaceLastAssistant ? [] : [userMsg]),
          {
            id: botTempId,
            role: 'assistant',
            text: streamText || 'How else can I help you shop on VYRAAN?',
            products: streamProducts.length > 0 ? streamProducts : undefined,
            suggestions: finalSuggestions,
          },
        ];
        persistLocalSnapshot(lid, snapshot, query);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botTempId && !m.text.trim() ? { ...m, text: '*Generation stopped.*' } : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botTempId
              ? {
                  ...m,
                  text:
                    err instanceof Error
                      ? err.message
                      : 'VYRAAN Ask AI is unavailable right now. Please try again.',
                  error: true,
                }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      setStatusLabel('');
      abortRef.current = null;
      scrollToEnd();
    }
  };

  const handleOpenThread = async (thread: SavedThread) => {
    if (streaming) abortRef.current?.abort();
    setActiveThreadId(thread.id);
    setHistoryOpen(false);
    if (!thread.remote) {
      setMessages(thread.messages);
      scrollToEnd(true);
      return;
    }
    try {
      const res = await apiFetch(`/api/ai/conversations/${encodeURIComponent(thread.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load chat.');
      const mapped: ChatMessage[] = (Array.isArray(data.messages) ? data.messages : []).map(
        (m: { id: string; role: 'user' | 'assistant'; content: string; metadata?: Record<string, unknown> }) => ({
          id: m.id,
          role: m.role,
          text: m.content,
          products: Array.isArray(m.metadata?.products) ? (m.metadata.products as MatchedProduct[]) : undefined,
          suggestions: Array.isArray(m.metadata?.suggestions) ? (m.metadata.suggestions as string[]) : undefined,
        })
      );
      setMessages(mapped);
      scrollToEnd(true);
    } catch {
      setMessages([]);
    }
  };

  const handleDeleteThread = async (thread: SavedThread) => {
    if (thread.remote) {
      await apiFetch(`/api/ai/conversations/${encodeURIComponent(thread.id)}`, { method: 'DELETE' }).catch(() => {});
      void refreshThreads();
    } else {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== thread.id);
        saveLocalThreads(next);
        return next;
      });
    }
    if (activeThreadId === thread.id) {
      setActiveThreadId(null);
      setMessages([]);
    }
  };

  const handleNewChat = () => {
    if (streaming) abortRef.current?.abort();
    setActiveThreadId(null);
    setMessages([]);
    setInput('');
    setVoiceNotice('');
    setHistoryOpen(false);
    inputRef.current?.focus();
  };

  const handleRegenerate = () => {
    if (streaming) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    void askAssistant(lastUser.text, true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askAssistant(input);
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
      setVoiceNotice('Listening… speak now');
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

  const filteredThreads = threads.filter(
    (t) => !historySearch.trim() || t.title.toLowerCase().includes(historySearch.trim().toLowerCase())
  );

  return (
    <>
      {open && (
        <div
          className={`fixed inset-0 z-50 bg-[#0B1221]/55 backdrop-blur-[2px] ${expanded ? '' : 'lg:hidden'}`}
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {open && (
        <div
          className={`fixed z-[60] flex flex-col overflow-hidden border border-[#DCE4F0] bg-white shadow-[0_28px_70px_-20px_rgba(11,18,33,0.5)] transition-all duration-200 ${
            expanded
              ? 'inset-3 rounded-3xl lg:inset-8 lg:mx-auto lg:max-w-4xl'
              : 'inset-x-0 bottom-0 h-[86dvh] rounded-t-3xl lg:inset-x-auto lg:bottom-22 lg:right-6 lg:h-[610px] lg:max-h-[calc(100vh-7.5rem)] lg:w-[420px] lg:rounded-3xl'
          }`}
          role="dialog"
          aria-label={aiTitle}
        >
          {/* Mobile grab bar */}
          <div className="flex justify-center bg-[#0B1221] pt-2 lg:hidden">
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between bg-[#0B1221] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5 ring-1 ring-[#D4AF37]/40">
                <BrandEmblem alt="VYRAAN" className="h-6 w-auto" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D78E]">
                  Luxury Shopping Assistant
                </p>
                <h3 className="truncate font-display text-sm font-bold leading-tight">{aiTitle}</h3>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setHistoryOpen((h) => !h)}
                aria-label="Past conversations"
                title="Past chats"
                className={`rounded-full p-2 transition-colors hover:bg-white/10 ${
                  historyOpen ? 'bg-white/15 text-[#F5D78E]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new chat"
                title="New chat"
                className="rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <MessageSquarePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                aria-label={expanded ? 'Collapse chat' : 'Expand chat'}
                title={expanded ? 'Compact view' : 'Expand view'}
                className="hidden rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
              >
                {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Ask AI"
                className="rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Shortcut strip */}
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

          {/* Main Area with Optional History Overlay */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {historyOpen && (
              <div className="absolute inset-0 z-20 flex flex-col bg-white p-3 lg:static lg:w-64 lg:shrink-0 lg:border-r lg:border-[#E6ECF5]">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-[#101828]">Past Chats</p>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="rounded p-1 text-[#667085] hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98A2B3]" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search chats…"
                    className="h-8 w-full rounded-lg border border-[#DCE4F0] bg-[#F8FAFD] pl-8 pr-2 text-xs focus:border-[#2563FF] focus:outline-none"
                  />
                </div>
                <div className="flex-1 space-y-1 overflow-y-auto">
                  {filteredThreads.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-[#98A2B3]">
                      No saved chats yet.
                    </p>
                  ) : (
                    filteredThreads.map((t) => (
                      <div
                        key={t.id}
                        className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          activeThreadId === t.id
                            ? 'bg-[#EEF4FF] font-semibold text-[#1D4ED8]'
                            : 'text-[#344054] hover:bg-[#F5F8FC]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenThread(t)}
                          className="min-w-0 flex-1 truncate text-left"
                        >
                          {t.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteThread(t)}
                          aria-label="Delete chat"
                          className="shrink-0 rounded p-1 text-[#98A2B3] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <p className="mt-2 border-t border-[#E6ECF5] pt-2 text-[10px] text-[#98A2B3]">
                  {isSignedIn
                    ? 'Synced securely to your Google account.'
                    : 'Sign in with Google to sync chats across devices.'}
                </p>
              </div>
            )}

            {/* Messages Stream */}
            <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFD] p-4">
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#E6ECF5] bg-white p-3.5 text-xs leading-relaxed text-[#475569]">
                    {aiGreeting}
                    <div className="mt-2 flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>Real published catalog, live stock &amp; store policies.</span>
                    </div>
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                    Try Asking
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void askAssistant(prompt)}
                        className="rounded-xl border border-[#DCE4F0] bg-white px-3 py-2.5 text-left text-xs font-medium text-[#101828] transition-colors hover:border-[#2563FF] hover:bg-[#F5F9FF] hover:text-[#2563FF]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isLastAssistant = msg.role === 'assistant' && idx === messages.length - 1;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#0B1221] text-white'
                            : msg.error
                              ? 'flex items-start gap-2 border border-rose-200 bg-rose-50 text-rose-900'
                              : 'border border-[#E6ECF5] bg-white text-[#1E293B]'
                        }`}
                      >
                        {msg.error && (
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                        )}
                        <div className="flex flex-col gap-1">
                          {msg.role === 'assistant' && !msg.error ? (
                            msg.text ? (
                              <AiMarkdown content={msg.text} />
                            ) : streaming && isLastAssistant ? (
                              <div className="flex items-center gap-2 text-xs text-[#667085]">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563FF]" />
                                <span>{statusLabel || 'Thinking…'}</span>
                              </div>
                            ) : null
                          ) : (
                            <span>{msg.text}</span>
                          )}

                          {msg.role === 'assistant' && !msg.error && !streaming && msg.text && (
                            <div className="mt-1 flex items-center gap-2.5 border-t border-black/5 pt-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-[#667085] hover:text-[#101828]"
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
                              {isLastAssistant && (
                                <button
                                  type="button"
                                  onClick={handleRegenerate}
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-[#667085] hover:text-[#101828]"
                                >
                                  <RotateCcw className="h-3 w-3" /> Regenerate
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {msg.products && msg.products.length > 0 && (
                        <div className="mt-2 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                          {msg.products.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center gap-2.5 rounded-xl border border-[#E6ECF5] bg-white p-2 shadow-2xs"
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
                                    {p.stock > 0 ? `${p.stock} left` : 'Sold out'}
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleActionRoute({ view: 'product', productId: p.id })}
                                    className="rounded-md border border-[#DCE4F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#101828] hover:border-[#2563FF]"
                                  >
                                    View
                                  </button>
                                  <button
                                    type="button"
                                    disabled={p.stock <= 0}
                                    onClick={() => onAddToCart(p.id, 1)}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#2563FF] px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                                  >
                                    <ShoppingBag className="h-3 w-3" /> Add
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

                      {msg.suggestions && msg.suggestions.length > 0 && !streaming && (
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
                  );
                })
              )}
              <div ref={endRef} />
            </div>
          </div>

          {/* Quick prompts strip */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#EEF2F8] bg-[#F8FAFD] px-3 py-2 no-scrollbar">
            {QUICK_STRIP_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={streaming}
                onClick={() => void askAssistant(q)}
                className="shrink-0 rounded-full border border-[#DCE4F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition-colors hover:border-[#2563FF] hover:text-[#2563FF] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Composer */}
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
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Stop generating"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B1221] text-[#F5D78E] transition-colors hover:bg-[#1E293B] disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Floating Launcher */}
      {!open && (
        <div className="fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-22 lg:right-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Open ${aiTitle}`}
            className="flex h-11 items-center gap-2 rounded-full bg-[#0B1221] px-4 text-xs font-bold text-[#F5D78E] shadow-[0_14px_30px_-8px_rgba(11,18,33,0.65)] ring-1 ring-[#D4AF37]/35 transition-transform duration-200 hover:scale-105 hover:bg-[#1E293B] lg:h-12"
          >
            <Sparkles className="h-4 w-4 text-[#F5D78E]" />
            <span>Ask AI</span>
          </button>
        </div>
      )}
    </>
  );
}
