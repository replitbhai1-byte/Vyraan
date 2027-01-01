import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  History,
  LayoutTemplate,
  Loader2,
  Megaphone,
  MessageSquarePlus,
  Mic,
  MicOff,
  Package,
  Pencil,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '../../lib/firebase';
import { AiMarkdown } from '../ui/AiMarkdown';
import { BrandEmblem } from '../ui/BrandLogo';
import { LUXURY_EASE } from '../ui/LuxuryMotion';

type AiTopic =
  | 'general'
  | 'website'
  | 'products'
  | 'orders'
  | 'inventory'
  | 'marketing'
  | 'troubleshooting'
  | 'reports';

interface PendingActionItem {
  id: string;
  actionType: string;
  summary: string;
  preview: {
    target?: string;
    productId?: string;
    changes?: Record<string, { before: unknown; after: unknown }>;
    fields?: Record<string, unknown>;
  };
  status: 'pending' | 'executed' | 'cancelled' | 'expired';
  result?: { verified?: boolean; message?: string; syncScope?: string } | null;
  expiresAt?: string;
}

interface AdminChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pendingActions?: PendingActionItem[];
  toolsUsed?: string[];
  error?: boolean;
  createdAt?: string;
}

interface ConversationItem {
  id: string;
  topic: AiTopic;
  title: string;
  messageCount?: number;
  lastMessageAt?: string;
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

function getSpeechCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const TOPICS: { id: AiTopic; label: string; icon: typeof Sparkles }[] = [
  { id: 'general', label: 'All Store', icon: Sparkles },
  { id: 'website', label: 'Website', icon: LayoutTemplate },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'marketing', label: 'Marketing', icon: Megaphone },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'troubleshooting', label: 'Errors & Fix', icon: Wrench },
];

const STARTER_PROMPTS: Record<AiTopic, string[]> = {
  general: [
    'Aaj kitne orders aaye aur pending UPI kitne hain?',
    'Which products are low in stock or out of stock?',
    'Show incomplete store settings',
    'Summarize this month’s real sales',
  ],
  website: [
    'Homepage banner change karna hai.',
    'Website par sale section show karo.',
    'Explain how to configure shipping & free delivery.',
    'Suggest homepage improvements for luxury feel.',
  ],
  products: [
    'Find products with missing images.',
    'Identify products with incomplete descriptions.',
    'New product add karne mein help karo.',
    'Products ki price update karni hai.',
  ],
  orders: [
    'Show pending orders right now.',
    'Show pending UPI verifications.',
    'Aaj ke sabhi orders dikhao.',
    'Draft a polite customer support reply for delayed delivery.',
  ],
  inventory: [
    'Low-stock products ki list banao.',
    'Which products are completely out of stock?',
    'Audit inventory health across categories.',
    'Stock update karna hai — guide me.',
  ],
  marketing: [
    'Prepare a festive promotional campaign for VYRAAN.',
    'New collection create karo.',
    'Write SEO title & description for our homepage.',
    'Draft a short WhatsApp/Instagram drop caption.',
  ],
  reports: [
    'Summarize this month’s sales & top products.',
    'Compare COD vs UPI order counts.',
    'Give me today’s complete business KPI snapshot.',
    'Show customer count and men/women style split.',
  ],
  troubleshooting: [
    'Explain today’s website errors.',
    'Check why catalog loading might be slow.',
    'Check database latency and active integrations.',
    'Check recent product import errors.',
  ],
};

function formatPreviewValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '(empty)';
  if (typeof val === 'boolean') return val ? 'Enabled / Yes' : 'Disabled / No';
  if (Array.isArray(val)) return val.join(', ') || '(empty)';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function ActionPreviewCard({
  action,
  onConfirm,
  onCancel,
  busyId,
}: {
  action: PendingActionItem;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  busyId: string | null;
}) {
  const isBusy = busyId === action.id;
  const changes = action.preview?.changes ? Object.entries(action.preview.changes) : [];
  const fields = action.preview?.fields ? Object.entries(action.preview.fields) : [];

  return (
    <div
      className={`mt-2.5 overflow-hidden rounded-2xl border transition-colors ${
        action.status === 'executed'
          ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
          : action.status === 'cancelled' || action.status === 'expired'
            ? 'border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/50'
            : 'border-[#D4AF37]/45 bg-[#FFFDF7] dark:border-[#D4AF37]/40 dark:bg-[#141A29]'
      }`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-black/5 px-3.5 py-2.5 dark:border-white/10">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A7B22] dark:text-[#F5D78E]">
            {action.status === 'executed'
              ? 'Verified & Saved'
              : action.status === 'cancelled'
                ? 'Cancelled'
                : action.status === 'expired'
                  ? 'Preview Expired'
                  : 'Confirmation Required'}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-[#101828] dark:text-slate-100">
            {action.summary}
          </p>
          {action.preview?.target && (
            <p className="mt-0.5 text-[11px] text-[#667085] dark:text-slate-400">
              Target: {action.preview.target}
            </p>
          )}
        </div>
        {action.status === 'executed' && (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        )}
      </div>

      {(changes.length > 0 || fields.length > 0) && (
        <div className="divide-y divide-black/5 px-3.5 py-1 text-[11.5px] dark:divide-white/5">
          {changes.map(([key, diff]) => (
            <div key={key} className="grid grid-cols-1 gap-1 py-2 sm:grid-cols-[130px_1fr] sm:items-center">
              <span className="font-semibold capitalize text-[#475569] dark:text-slate-300">
                {key.replace(/([A-Z])/g, ' $1')}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 line-through dark:bg-rose-950/50 dark:text-rose-300">
                  {formatPreviewValue(diff.before)}
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-[#667085]" />
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {formatPreviewValue(diff.after)}
                </span>
              </div>
            </div>
          ))}
          {fields.map(([key, val]) => (
            <div key={key} className="grid grid-cols-1 gap-0.5 py-1.5 sm:grid-cols-[130px_1fr]">
              <span className="font-semibold text-[#475569] dark:text-slate-300">{key}</span>
              <span className="text-[#101828] dark:text-slate-100">{formatPreviewValue(val)}</span>
            </div>
          ))}
        </div>
      )}

      {action.status === 'executed' && action.result?.message && (
        <div className="border-t border-emerald-200/70 px-3.5 py-2 text-[11.5px] font-medium text-emerald-800 dark:border-emerald-800/50 dark:text-emerald-300">
          {action.result.message}
        </div>
      )}

      {action.status === 'pending' && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/5 px-3.5 py-2.5 dark:border-white/10">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onCancel(action.id)}
            className="rounded-lg border border-[#DCE4F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConfirm(action.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1221] px-3.5 py-1.5 text-xs font-semibold text-[#F5D78E] shadow-xs transition hover:bg-[#1E293B] disabled:opacity-60 dark:bg-[#2563FF] dark:text-white dark:hover:bg-[#1D4ED8]"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" /> Confirm &amp; Apply
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

async function parseSseResponse(
  res: Response,
  handlers: {
    onMeta?: (d: { conversation?: ConversationItem }) => void;
    onStatus?: (d: { label?: string }) => void;
    onDelta?: (d: { text?: string }) => void;
    onAction?: (d: { action?: PendingActionItem }) => void;
    onDone?: (d: {
      conversation?: ConversationItem;
      message?: { id: string; content: string; metadata?: Record<string, unknown> };
      pendingActions?: PendingActionItem[];
      toolsUsed?: string[];
      aborted?: boolean;
    }) => void;
    onError?: (d: { error?: string }) => void;
  }
) {
  if (!res.body) throw new Error('Streaming response body unavailable.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() || '';
    for (const frame of frames) {
      const lines = frame.split('\n');
      let event = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine);
        if (event === 'meta') handlers.onMeta?.(parsed);
        else if (event === 'status') handlers.onStatus?.(parsed);
        else if (event === 'delta') handlers.onDelta?.(parsed);
        else if (event === 'action') handlers.onAction?.(parsed);
        else if (event === 'done') handlers.onDone?.(parsed);
        else if (event === 'error') handlers.onError?.(parsed);
      } catch {
        // ignore malformed partial frames
      }
    }
  }
}

export function AdminAskAiView({
  onRefreshCatalog,
  onNotify,
}: {
  onRefreshCatalog?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeTopic, setActiveTopic] = useState<AiTopic>('general');
  const [filterTopic, setFilterTopic] = useState<'all' | AiTopic>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const scrollToEnd = useCallback((instant = false) => {
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth' });
    }, 30);
  }, []);

  const loadConversations = useCallback(async (q = searchQuery, topic = filterTopic) => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (topic !== 'all') params.set('topic', topic);
      const res = await authFetch(`/api/admin/ai/conversations?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { conversations?: ConversationItem[] };
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
    } catch {
      // silent retry on next user action
    }
  }, [searchQuery, filterTopic]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConversations(searchQuery, filterTopic);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery, filterTopic, loadConversations]);

  const openConversation = useCallback(async (id: string) => {
    if (streaming) abortRef.current?.abort();
    setLoadingHistory(true);
    setActiveConvId(id);
    setDrawerOpen(false);
    try {
      const res = await authFetch(`/api/admin/ai/conversations/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load chat.');
      if (data.conversation?.topic) setActiveTopic(data.conversation.topic as AiTopic);
      const mapped: AdminChatMessage[] = (Array.isArray(data.messages) ? data.messages : []).map(
        (m: { id: string; role: 'user' | 'assistant'; content: string; metadata?: Record<string, unknown>; createdAt?: string }) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          pendingActions: Array.isArray(m.metadata?.pendingActions)
            ? (m.metadata.pendingActions as PendingActionItem[])
            : undefined,
          toolsUsed: Array.isArray(m.metadata?.toolsUsed)
            ? (m.metadata.toolsUsed as string[])
            : undefined,
          createdAt: m.createdAt,
        })
      );
      setMessages(mapped);
      scrollToEnd(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load conversation.');
    } finally {
      setLoadingHistory(false);
    }
  }, [onNotify, scrollToEnd, streaming]);

  const startNewChat = (topic: AiTopic = activeTopic) => {
    if (streaming) abortRef.current?.abort();
    setActiveConvId(null);
    setActiveTopic(topic);
    setMessages([]);
    setInput('');
    setStatusLabel('');
    setDrawerOpen(false);
    textareaRef.current?.focus();
  };

  const handleRename = async (id: string) => {
    const title = renameValue.trim();
    if (!title) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await authFetch(`/api/admin/ai/conversations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('Could not rename chat.');
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rename failed.');
    } finally {
      setRenamingId(null);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/ai/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete chat.');
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
      onNotify('Conversation deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleClearConversation = async () => {
    if (streaming) return;
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    try {
      const res = await authFetch(`/api/admin/ai/conversations/${encodeURIComponent(activeConvId)}/clear`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Could not clear conversation.');
      setMessages([]);
      onNotify('Conversation messages cleared.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not clear messages.');
    }
  };

  const sendPrompt = async (rawText: string, replaceLastAssistant = false) => {
    const text = rawText.trim();
    if (!text || streaming) return;
    setInput('');
    setStatusLabel('Thinking…');

    const userMsgId = `u-${Date.now()}`;
    const botTempId = `a-${Date.now()}`;

    if (replaceLastAssistant) {
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length > 0 && copy[copy.length - 1]!.role === 'assistant') {
          copy.pop();
        }
        return [...copy, { id: botTempId, role: 'assistant', content: '' }];
      });
    } else {
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: text },
        { id: botTempId, role: 'assistant', content: '' },
      ]);
    }
    scrollToEnd();

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      const res = await authFetch('/api/admin/ai/chat/stream', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConvId || undefined,
          message: text,
          topic: activeTopic,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `Request failed (${res.status}).` }));
        throw new Error(errData.error || 'Ask AI could not respond.');
      }

      let streamActions: PendingActionItem[] = [];
      let streamContent = '';

      await parseSseResponse(res, {
        onMeta: (d) => {
          if (d.conversation) {
            setActiveConvId(d.conversation.id);
            setConversations((prev) => {
              const without = prev.filter((c) => c.id !== d.conversation!.id);
              return [d.conversation!, ...without];
            });
          }
        },
        onStatus: (d) => {
          if (d.label) setStatusLabel(d.label);
        },
        onDelta: (d) => {
          if (d.text) {
            streamContent += d.text;
            setStatusLabel('');
            setMessages((prev) =>
              prev.map((m) => (m.id === botTempId ? { ...m, content: streamContent } : m))
            );
            scrollToEnd(true);
          }
        },
        onAction: (d) => {
          if (d.action) {
            streamActions = [...streamActions, d.action];
            setMessages((prev) =>
              prev.map((m) => (m.id === botTempId ? { ...m, pendingActions: streamActions } : m))
            );
            scrollToEnd();
          }
        },
        onDone: (d) => {
          const finalText = d.message?.content || streamContent;
          const finalActions = d.pendingActions?.length ? d.pendingActions : streamActions;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botTempId
                ? {
                    ...m,
                    id: d.message?.id || botTempId,
                    content: finalText || (finalActions.length ? 'Please review and confirm the preview below.' : ''),
                    pendingActions: finalActions.length ? finalActions : undefined,
                    toolsUsed: d.toolsUsed,
                  }
                : m
            )
          );
          if (d.conversation) {
            setActiveConvId(d.conversation.id);
          }
          void loadConversations();
        },
        onError: (d) => {
          throw new Error(d.error || 'Ask AI returned an error.');
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botTempId && !m.content.trim()
              ? { ...m, content: '*Generation stopped.*' }
              : m
          )
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Something went wrong.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botTempId ? { ...m, content: msg, error: true } : m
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

  const handleRegenerate = () => {
    if (streaming) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    void sendPrompt(lastUser.content, true);
  };

  const handleConfirmAction = async (actionId: string) => {
    setActionBusyId(actionId);
    try {
      const res = await authFetch(`/api/admin/ai/actions/${encodeURIComponent(actionId)}/confirm`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not apply action.');
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          pendingActions: m.pendingActions?.map((a) =>
            a.id === actionId
              ? { ...a, status: 'executed', result: data.result }
              : a
          ),
        }))
      );
      onRefreshCatalog?.();
      onNotify(data.result?.message || 'Change verified and saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action confirmation failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelAction = async (actionId: string) => {
    setActionBusyId(actionId);
    try {
      const res = await authFetch(`/api/admin/ai/actions/${encodeURIComponent(actionId)}/cancel`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Could not cancel preview.');
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          pendingActions: m.pendingActions?.map((a) =>
            a.id === actionId ? { ...a, status: 'cancelled' } : a
          ),
        }))
      );
      onNotify('Action cancelled — nothing was changed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not cancel action.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      onNotify('Voice input is not supported in this browser.');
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
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const starterList = useMemo(() => STARTER_PROMPTS[activeTopic] || STARTER_PROMPTS.general, [activeTopic]);

  const SidebarPanel = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0E1525] border-r border-[#E6ECF5] dark:border-slate-800">
      <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF5] dark:border-slate-800 p-3">
        <button
          type="button"
          onClick={() => startNewChat(activeTopic)}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0B1221] px-3 py-2 text-xs font-semibold text-[#F5D78E] transition hover:bg-[#1E293B] dark:bg-[#2563FF] dark:text-white dark:hover:bg-[#1D4ED8]"
        >
          <MessageSquarePlus className="h-4 w-4" /> New Chat
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close chat history"
          className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3 pb-2 space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98A2B3]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search past chats…"
            className="h-8.5 w-full rounded-lg border border-[#DCE4F0] dark:border-slate-700 bg-[#F8FAFD] dark:bg-slate-900 pl-8 pr-2.5 text-xs text-[#101828] dark:text-slate-100 focus:border-[#2563FF] focus:outline-none"
          />
        </div>
        <select
          value={filterTopic}
          onChange={(e) => setFilterTopic(e.target.value as 'all' | AiTopic)}
          aria-label="Filter chats by topic"
          className="h-8 w-full rounded-lg border border-[#DCE4F0] dark:border-slate-700 bg-[#F8FAFD] dark:bg-slate-900 px-2.5 text-[11.5px] font-medium text-[#475569] dark:text-slate-300 focus:border-[#2563FF] focus:outline-none"
        >
          <option value="all">All Topics</option>
          {TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
        {conversations.length === 0 ? (
          <p className="px-3 py-8 text-center text-[11.5px] text-[#98A2B3]">
            {searchQuery.trim() ? 'No matching conversations.' : 'Your past chats will appear here.'}
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeConvId;
            return (
              <div
                key={conv.id}
                className={`group relative rounded-xl px-2.5 py-2 transition-colors ${
                  active
                    ? 'bg-[#EEF4FF] text-[#1D4ED8] dark:bg-[#2563FF]/20 dark:text-[#93C5FD]'
                    : 'text-[#344054] hover:bg-[#F5F8FC] dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                {renamingId === conv.id ? (
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={() => void handleRename(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleRename(conv.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="w-full rounded border border-[#2563FF] bg-white px-1.5 py-0.5 text-xs text-[#101828] dark:bg-slate-900 dark:text-white"
                  />
                ) : confirmDeleteId === conv.id ? (
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-semibold text-rose-600 dark:text-rose-400">Delete chat?</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold dark:border-slate-600"
                      >
                        No
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void openConversation(conv.id)}
                    className="w-full pr-11 text-left"
                  >
                    <p className="truncate text-xs font-semibold leading-snug">{conv.title}</p>
                    <p className="mt-0.5 text-[10px] capitalize text-[#98A2B3]">
                      {conv.topic.replace('-', ' ')}
                      {typeof conv.messageCount === 'number' && conv.messageCount > 0
                        ? ` · ${conv.messageCount} msgs`
                        : ''}
                    </p>
                  </button>
                )}

                {renamingId !== conv.id && confirmDeleteId !== conv.id && (
                  <div className="absolute right-1.5 top-2 hidden items-center gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(conv.id);
                        setRenameValue(conv.title);
                      }}
                      aria-label="Rename conversation"
                      className="rounded p-1 text-[#667085] hover:bg-white hover:text-[#101828] dark:hover:bg-slate-700 dark:hover:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(conv.id)}
                      aria-label="Delete conversation"
                      className="rounded p-1 text-[#667085] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-9.5rem)] min-h-[540px] lg:h-[calc(100vh-7.5rem)] overflow-hidden rounded-2xl border border-[#DCE4F0] dark:border-slate-800 bg-white dark:bg-[#0B1221] shadow-sm">
      {/* Desktop Conversation Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarPanel}</aside>

      {/* Mobile History Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#0B1221]/60 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.25, ease: LUXURY_EASE }}
              className="relative h-full w-72 max-w-[85vw] shadow-2xl"
            >
              {SidebarPanel}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Chat Pane */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#F8FAFD] dark:bg-[#0B1221]">
        {/* Top Copilot Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] px-3.5 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open chat history"
              className="rounded-lg border border-[#DCE4F0] dark:border-slate-700 p-1.5 text-[#344054] dark:text-slate-200 lg:hidden"
            >
              <History className="h-4 w-4" />
            </button>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1221] ring-1 ring-[#D4AF37]/40">
              <BrandEmblem alt="VYRAAN" className="h-5 w-auto" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-bold text-[#101828] dark:text-white">
                VYRAAN ASK AI
              </h2>
              <p className="truncate text-[10.5px] font-medium text-[#667085] dark:text-slate-400">
                Super Admin Business Copilot · Hindi, Hinglish &amp; English
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => startNewChat(activeTopic)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4F0] dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-[#344054] dark:text-slate-200 hover:border-[#2563FF] lg:hidden"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" /> New
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                disabled={streaming}
                onClick={() => void handleClearConversation()}
                title="Clear messages"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4F0] dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-[#667085] hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 dark:text-slate-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Topic Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#E6ECF5] dark:border-slate-800 bg-white/70 dark:bg-[#0E1525] px-3.5 py-2 no-scrollbar sm:px-5">
          {TOPICS.map((t) => {
            const Icon = t.icon;
            const active = activeTopic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTopic(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-[#0B1221] bg-[#0B1221] text-[#F5D78E] dark:border-[#2563FF] dark:bg-[#2563FF] dark:text-white'
                    : 'border-[#DCE4F0] bg-white text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3 w-3" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-3.5 py-5 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {loadingHistory ? (
              <div className="flex items-center justify-center py-20 text-xs text-[#667085]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2563FF]" />
                Loading conversation…
              </div>
            ) : messages.length === 0 ? (
              <div className="py-6 sm:py-10">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1221] ring-1 ring-[#D4AF37]/40 shadow-lg">
                  <BrandEmblem alt="VYRAAN" className="h-9 w-auto" />
                </div>
                <h3 className="mt-4 text-center font-display text-xl font-bold text-[#101828] dark:text-white">
                  How can I help run VYRAAN today?
                </h3>
                <p className="mx-auto mt-1.5 max-w-lg text-center text-xs leading-relaxed text-[#667085] dark:text-slate-400">
                  Ask in Hindi, Hinglish, or English about live orders, stock, sales, banners, product descriptions, settings, or errors. Any change shows a preview for your confirmation before saving.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {starterList.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendPrompt(prompt)}
                      className="rounded-2xl border border-[#DCE4F0] dark:border-slate-700/80 bg-white dark:bg-[#11192C] p-3.5 text-left text-xs font-medium text-[#101828] dark:text-slate-100 shadow-xs transition hover:border-[#2563FF] hover:bg-[#F5F9FF] dark:hover:border-[#2563FF] dark:hover:bg-[#16213A]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Connected to live VYRAAN database · Confirmation required before edits</span>
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === 'assistant' && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0B1221] ring-1 ring-[#D4AF37]/40">
                        <BrandEmblem alt="VYRAAN" className="h-4 w-auto" />
                      </div>
                    )}

                    <div
                      className={`min-w-0 ${
                        msg.role === 'user'
                          ? 'max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0B1221] px-4 py-2.5 text-[13px] leading-relaxed text-white dark:bg-[#2563FF]'
                          : 'max-w-[92%] flex-1'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      ) : (
                        <div
                          className={`rounded-2xl rounded-tl-sm border px-4 py-3 ${
                            msg.error
                              ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200'
                              : 'border-[#E6ECF5] bg-white text-[#1E293B] shadow-2xs dark:border-slate-800 dark:bg-[#11192C] dark:text-slate-100'
                          }`}
                        >
                          {msg.error && (
                            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                              <AlertCircle className="h-3.5 w-3.5" /> Unable to complete request
                            </div>
                          )}

                          {msg.content ? (
                            <AiMarkdown content={msg.content} />
                          ) : streaming && isLastAssistant ? (
                            <div className="flex items-center gap-2 text-xs text-[#667085] dark:text-slate-400">
                              <span className="inline-flex gap-1">
                                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#2563FF] [animation-delay:-0.2s]" />
                                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#2563FF] [animation-delay:-0.1s]" />
                                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#2563FF]" />
                              </span>
                              <span>{statusLabel || 'Thinking…'}</span>
                            </div>
                          ) : null}

                          {streaming && isLastAssistant && msg.content && statusLabel && (
                            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[10.5px] font-medium text-[#1D4ED8] dark:bg-[#2563FF]/20 dark:text-[#93C5FD]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {statusLabel}
                            </div>
                          )}

                          {msg.pendingActions?.map((act) => (
                            <ActionPreviewCard
                              key={act.id}
                              action={act}
                              onConfirm={handleConfirmAction}
                              onCancel={handleCancelAction}
                              busyId={actionBusyId}
                            />
                          ))}

                          {!streaming && msg.content && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-black/5 pt-2 dark:border-white/5">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-[#667085] hover:bg-slate-100 hover:text-[#101828] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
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
                                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-[#667085] hover:bg-slate-100 hover:text-[#101828] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                                >
                                  <RotateCcw className="h-3 w-3" /> Regenerate
                                </button>
                              )}
                              {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                                <span className="ml-auto text-[10px] text-[#98A2B3]">
                                  Live data · {msg.toolsUsed.length}{' '}
                                  {msg.toolsUsed.length === 1 ? 'check' : 'checks'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] px-3 py-3 sm:px-5"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Stop voice input' : 'Voice input'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-[#DCE4F0] bg-[#F8FAFD] text-[#475569] hover:border-[#2563FF] hover:text-[#2563FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask VYRAAN AI in Hindi, Hinglish, or English… (Shift+Enter for new line)"
              className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-[#DCE4F0] dark:border-slate-700 bg-[#F8FAFD] dark:bg-slate-900 px-3.5 py-2.5 text-xs sm:text-[13px] text-[#101828] dark:text-slate-100 placeholder:text-[#98A2B3] focus:border-[#2563FF] focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
            />
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop generating"
                className="flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white transition hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B1221] text-[#F5D78E] transition hover:bg-[#1E293B] disabled:opacity-40 dark:bg-[#2563FF] dark:text-white dark:hover:bg-[#1D4ED8]"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl text-center text-[10px] text-[#98A2B3]">
            VYRAAN Ask AI uses live authorized store data and asks before applying any edits.
          </p>
        </form>
      </div>
    </div>
  );
}
