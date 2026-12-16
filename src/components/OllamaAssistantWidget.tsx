import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  PlusCircle,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import type { AssistantKnowledgeItem, NavSection } from '../types/radio';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  conversationId?: number | null;
  learnedItem?: AssistantKnowledgeItem | null;
  recalledCount?: number;
  suggestedFollowUps?: string[];
  feedback?: -1 | 0 | 1;
}

interface OllamaAssistantWidgetProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
  externalOpenSignal?: number;
}

const STARTER_PROMPTS = [
  'Explain every picture and section on Polo Energy AI Radio Platform',
  'How do I play actual artist music and upload to the front page?',
  'Give me step-by-step instructions to set up the Ollama Broadcasting Network',
  'How does the SQL database connect the frontend and backend?',
];

export const OllamaAssistantWidget: React.FC<OllamaAssistantWidgetProps> = ({
  onNavigate,
  externalOpenSignal,
}) => {
  const { data, apiFetch } = useRadio();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'memory'>('chat');

  const sessionId = useMemo(
    () => `polo-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    [],
  );

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Welcome to the Polo Energy AI Radio Platform Self-Taught Ollama Assistant (llama3.2). Ask me about any picture or feature in this software, how to upload music & YouTube videos to the front page, how to set up your SQL server or Ollama broadcasting network, or teach me new studio rules—I store learned insights permanently in PostgreSQL SQL as we talk.',
      suggestedFollowUps: STARTER_PROMPTS.slice(0, 3),
    },
  ]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [knowledge, setKnowledge] = useState<AssistantKnowledgeItem[]>([]);
  const [loadingKnowledge, setLoadingKnowledge] = useState(false);

  // Teach form state
  const [teachTopic, setTeachTopic] = useState('');
  const [teachPattern, setTeachPattern] = useState('');
  const [teachFact, setTeachFact] = useState('');
  const [teaching, setTeaching] = useState(false);
  const [teachSuccess, setTeachSuccess] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (externalOpenSignal && externalOpenSignal > 0) {
      setOpen(true);
    }
  }, [externalOpenSignal]);

  const fetchKnowledge = async () => {
    setLoadingKnowledge(true);
    try {
      const res = await apiFetch<{ knowledge: AssistantKnowledgeItem[] }>(
        '/api/ai/assistant/knowledge',
      );
      setKnowledge(res.knowledge || []);
    } catch {
      // Keep existing state if fetch fails
    } finally {
      setLoadingKnowledge(false);
    }
  };

  useEffect(() => {
    if (open) {
      void fetchKnowledge();
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, activeTab]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || sending) return;

    setInput('');
    setActiveTab('chat');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        conversationId: number | null;
        learnedItem: AssistantKnowledgeItem | null;
        recalledCount: number;
        totalMemories: number;
        suggestedFollowUps: string[];
        model: string;
      }>('/api/ai/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ sessionId, message: trimmed }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          conversationId: res.conversationId,
          learnedItem: res.learnedItem,
          recalledCount: res.recalledCount,
          suggestedFollowUps: res.suggestedFollowUps,
          feedback: 0,
        },
      ]);

      if (res.learnedItem) {
        void fetchKnowledge();
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach Ollama model (llama3.2). Check OLLAMA_BASE_URL in the server environment.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          content: msg,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleFeedback = async (msgId: string, conversationId: number, value: 1 | -1) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, feedback: value } : m)),
    );
    try {
      await apiFetch('/api/ai/assistant/feedback', {
        method: 'POST',
        body: JSON.stringify({ conversationId, feedback: value }),
      });
    } catch {
      // Non-blocking
    }
  };

  const handleTeachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teachTopic.trim() || !teachFact.trim()) return;
    setTeaching(true);
    setTeachSuccess(null);
    try {
      await apiFetch('/api/ai/assistant/teach', {
        method: 'POST',
        body: JSON.stringify({
          topic: teachTopic.trim(),
          questionPattern: teachPattern.trim() || teachTopic.trim(),
          knowledgeText: teachFact.trim(),
        }),
      });
      setTeachTopic('');
      setTeachPattern('');
      setTeachFact('');
      setTeachSuccess('Saved to PostgreSQL SQL Memory! The Ollama assistant will recall this instruction in future replies.');
      await fetchKnowledge();
    } catch {
      // Handled via error UI if needed
    } finally {
      setTeaching(false);
    }
  };

  const memoryCount = knowledge.length || data?.assistantKnowledgeCount || 7;

  return (
    <>
      {/* Floating Launch Button (positioned above PersistentPlayer) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Self-Taught Ollama AI Assistant"
          className="tactile-btn-primary fixed bottom-24 right-5 z-50 inline-flex items-center gap-2.5 rounded-md px-4 py-3 text-xs font-semibold text-white shadow-2xl"
        >
          <Bot className="h-4 w-4" />
          <span>AI Guide · Ollama llama3.2</span>
          <span className="rounded-xs bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-blue-200 tabular-nums">
            {memoryCount} mem
          </span>
        </button>
      )}

      {/* Assistant Drawer */}
      {open && (
        <aside
          aria-label="Polo Energy Self-Taught Ollama AI Assistant"
          className="console-panel-double fixed bottom-24 right-4 z-[60] flex h-[min(620px,78vh)] w-[min(450px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A0F1A] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-600/20 border border-blue-500/40 text-blue-400">
                <Brain className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-lg font-bold text-white">
                  Polo Energy Self-Taught AI
                </div>
                <div className="truncate font-mono text-[10px] text-slate-400">
                  Ollama llama3.2 · {memoryCount} SQL Memories
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs: Chat vs Self-Taught Memory */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#080C14] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-sm py-2 transition-colors ${
                activeTab === 'chat'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Live Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('memory')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-sm py-2 transition-colors ${
                activeTab === 'memory'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Self-Taught Memory ({memoryCount})
            </button>
          </div>

          {activeTab === 'chat' ? (
            <>
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#060910]"
              >
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-md px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-blue-600 text-white'
                          : m.role === 'error'
                            ? 'border border-amber-500/40 bg-amber-950/30 text-amber-200'
                            : 'console-well text-slate-200'
                      }`}
                    >
                      {m.content}

                      {m.role === 'error' && (
                        <div className="mt-2.5 flex flex-wrap gap-2 border-t border-amber-500/30 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              onNavigate('helphub', 'ollama');
                            }}
                            className="inline-flex items-center gap-1 rounded-sm bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                          >
                            <BookOpen className="h-3 w-3" />
                            Open Ollama Setup Guide in HelpHub
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('memory')}
                            className="inline-flex items-center gap-1 rounded-sm bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Database className="h-3 w-3" />
                            Browse SQL Memory
                          </button>
                        </div>
                      )}

                      {m.learnedItem && (
                        <div className="mt-2.5 rounded-sm border border-emerald-500/40 bg-emerald-950/30 p-2 text-[11px] text-emerald-200">
                          <div className="font-semibold text-emerald-300">
                            Self-Learned &amp; Saved to SQL Memory: {m.learnedItem.topic}
                          </div>
                          <div className="mt-0.5 text-emerald-100/90">
                            {m.learnedItem.knowledgeText}
                          </div>
                        </div>
                      )}
                    </div>

                    {m.role === 'assistant' && m.conversationId && (
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                        {typeof m.recalledCount === 'number' && (
                          <span>Recalled {m.recalledCount} SQL memories</span>
                        )}
                        <button
                          type="button"
                          aria-label="Helpful answer"
                          onClick={() => void handleFeedback(m.id, m.conversationId!, 1)}
                          className={`p-1 rounded-xs hover:text-emerald-400 ${
                            m.feedback === 1 ? 'text-emerald-400' : ''
                          }`}
                        >
                          <ThumbsUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Needs improvement"
                          onClick={() => void handleFeedback(m.id, m.conversationId!, -1)}
                          className={`p-1 rounded-xs hover:text-rose-400 ${
                            m.feedback === -1 ? 'text-rose-400' : ''
                          }`}
                        >
                          <ThumbsDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    {m.suggestedFollowUps && m.suggestedFollowUps.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.suggestedFollowUps.slice(0, 3).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void sendMessage(q)}
                            className="rounded-sm border border-slate-700/80 bg-[#0D1322] px-2.5 py-1 text-left text-[11px] text-blue-300 hover:border-blue-500/60 hover:text-white"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {sending && (
                  <div className="text-xs font-mono text-blue-400 animate-pulse">
                    Querying Ollama llama3.2 + SQL Memory...
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex items-center gap-2 border-t border-slate-800 bg-[#0A0F1A] p-3"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask instructions or teach the AI something new..."
                  className="console-well flex-1 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="tactile-btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#060910]">
              <form
                onSubmit={handleTeachSubmit}
                className="console-panel rounded-md p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Teach the Self-Learning Model (Saved in SQL)</span>
                </div>
                <input
                  type="text"
                  required
                  value={teachTopic}
                  onChange={(e) => setTeachTopic(e.target.value)}
                  placeholder="Topic (e.g., Station Rotation Rule, Studio Gear)"
                  className="console-well w-full rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
                <input
                  type="text"
                  value={teachPattern}
                  onChange={(e) => setTeachPattern(e.target.value)}
                  placeholder="Keywords (optional, e.g., rotation rules, artist upload)"
                  className="console-well w-full rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
                <textarea
                  rows={2}
                  required
                  minLength={8}
                  value={teachFact}
                  onChange={(e) => setTeachFact(e.target.value)}
                  placeholder="Write the exact instruction or fact you want the Ollama assistant to remember..."
                  className="console-well w-full rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
                {teachSuccess && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{teachSuccess}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={teaching}
                  className="tactile-btn-primary w-full rounded-md py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {teaching ? 'Saving to SQL...' : 'Teach & Store in SQL Memory'}
                </button>
              </form>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Active SQL Knowledge Entries ({knowledge.length})
                  </span>
                  {loadingKnowledge && (
                    <span className="font-mono text-[10px] text-slate-400">Syncing...</span>
                  )}
                </div>

                {knowledge.map((item) => (
                  <div
                    key={item.id}
                    className="console-well rounded-md p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{item.topic}</span>
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          item.source === 'self_learned'
                            ? 'text-emerald-400'
                            : item.source === 'user_taught'
                              ? 'text-violet-400'
                              : 'text-blue-400'
                        }`}
                      >
                        {item.source.replace('_', ' ')} · {item.confidenceScore}%
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {item.knowledgeText}
                    </p>
                    <div className="font-mono text-[10px] text-slate-500">
                      Recalled {item.usageCount} times
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </>
  );
};
