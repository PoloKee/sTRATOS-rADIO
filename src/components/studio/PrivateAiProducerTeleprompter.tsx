import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  FileText,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { ExecutiveBroadcastProducerOutput } from '../../lib/ollama';
import type { RundownSegment } from '../../types/studio';

interface PrivateAiProducerTeleprompterProps {
  showTitle: string;
  stationName: string;
  mode: string;
  hostName: string;
  activeSegment: RundownSegment | null;
  silenceSec: number;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onToast: (msg: string) => void;
}

export const PrivateAiProducerTeleprompter: React.FC<PrivateAiProducerTeleprompterProps> = ({
  showTitle,
  stationName,
  mode,
  hostName,
  activeSegment,
  silenceSec,
  getAuthHeaders,
  onToast,
}) => {
  const [railTab, setRailTab] = useState<'teleprompter' | 'ai_producer'>('teleprompter');

  // Teleprompter state (Strictly Private)
  const [scriptText, setScriptText] = useState(
    activeSegment?.teleprompterScript ||
      'Welcome worldwide to Polo Energy AI Radio & Television Network! You are live on air from Broadcast Studio A.',
  );
  const [pronunciation, setPronunciation] = useState(activeSegment?.pronunciationNotes || '');
  const [scrolling, setScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(28);
  const [fontSize, setFontSize] = useState(19);
  const [editMode, setEditMode] = useState(false);
  const [timerSec, setTimerSec] = useState(activeSegment?.durationSec || 180);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // AI Executive Producer (Ollama qwen3.5) state
  const [taskType, setTaskType] = useState<
    | 'rundown'
    | 'dj_intro'
    | 'talking_points'
    | 'interview_questions'
    | 'countdown_commentary'
    | 'artist_bio'
    | 'commercial_script'
    | 'post_show_report'
    | 'promo_copy'
    | 'captions_summary'
  >('dj_intro');
  const [brief, setBrief] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiResult, setAiResult] = useState<ExecutiveBroadcastProducerOutput | null>(null);
  const [aiSourceNotice, setAiSourceNotice] = useState<string | null>(null);

  useEffect(() => {
    if (activeSegment) {
      if (activeSegment.teleprompterScript) setScriptText(activeSegment.teleprompterScript);
      if (activeSegment.pronunciationNotes !== null) {
        setPronunciation(activeSegment.pronunciationNotes || '');
      }
      setTimerSec(activeSegment.durationSec || 180);
    }
  }, [activeSegment]);

  // Teleprompter auto-scroll loop
  useEffect(() => {
    if (!scrolling) return;
    const id = window.setInterval(() => {
      if (scrollerRef.current) {
        scrollerRef.current.scrollTop += Math.max(1, Math.round(scrollSpeed / 12));
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [scrolling, scrollSpeed]);

  // Segment countdown timer
  useEffect(() => {
    if (!scrolling || timerSec <= 0) return;
    const id = window.setInterval(() => {
      setTimerSec((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [scrolling, timerSec]);

  const handleRunAiProducer = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/ai-producer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          taskType,
          showTitle,
          stationName,
          mode,
          hostName,
          contextNotes: brief,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI Producer failed');
      setAiResult(json.result);
      setAiSourceNotice(json.ollamaNotice || null);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'AI Executive Producer error');
    } finally {
      setGenerating(false);
    }
  };

  let interviewQuestions: string[] = [];
  if (activeSegment?.interviewQuestionsJson) {
    try {
      interviewQuestions = JSON.parse(activeSegment.interviewQuestionsJson);
    } catch {
      interviewQuestions = [];
    }
  }

  return (
    <div className="console-panel flex flex-col rounded-lg p-4 space-y-3">
      {/* Private Studio Privacy Badge */}
      <div className="flex items-center justify-between rounded bg-slate-950 border border-slate-800 px-3 py-1.5 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
          <Lock className="h-3 w-3" /> PRIVATE STUDIO RAIL ONLY
        </span>
        <span className="text-slate-400">Hidden from Live Audience</span>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-md bg-slate-950 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setRailTab('teleprompter')}
          className={`flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-semibold ${
            railTab === 'teleprompter' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileText className="h-3.5 w-3.5" /> Teleprompter
        </button>
        <button
          type="button"
          onClick={() => setRailTab('ai_producer')}
          className={`flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-semibold ${
            railTab === 'ai_producer' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Bot className="h-3.5 w-3.5" /> AI Producer
        </button>
      </div>

      {silenceSec > 6 && (
        <div className="rounded border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-200">
          <strong>AI Producer Alert:</strong> {silenceSec.toFixed(1)}s low-signal silence detected on master bus. Check mic or music deck!
        </div>
      )}

      {railTab === 'teleprompter' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScrolling((s) => !s)}
                className={`inline-flex items-center gap-1 rounded px-3 py-1.5 font-semibold ${
                  scrolling ? 'bg-amber-500 text-slate-950' : 'tactile-btn-primary text-white'
                }`}
              >
                {scrolling ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {scrolling ? 'Pause' : 'Auto-Scroll'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
                  setTimerSec(activeSegment?.durationSec || 180);
                }}
                className="tactile-btn rounded p-1.5 text-slate-300"
                title="Reset scroll & timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditMode((m) => !m)}
                className="tactile-btn rounded px-2.5 py-1.5 text-[11px] text-slate-200"
              >
                {editMode ? 'Read View' : 'Edit'}
              </button>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-blue-300 tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {Math.floor(timerSec / 60)}:{String(timerSec % 60).padStart(2, '0')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
            <label className="flex items-center justify-between gap-2">
              <span>Speed</span>
              <input
                type="range"
                min={8}
                max={60}
                value={scrollSpeed}
                onChange={(e) => setScrollSpeed(Number(e.target.value))}
                className="w-24 accent-blue-500"
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>Size ({fontSize}px)</span>
              <input
                type="range"
                min={14}
                max={32}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-20 accent-blue-500"
              />
            </label>
          </div>

          {editMode ? (
            <textarea
              rows={9}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-slate-950 p-3 text-sm text-white leading-relaxed"
            />
          ) : (
            <div
              ref={scrollerRef}
              style={{ fontSize: `${fontSize}px` }}
              className="h-64 overflow-y-auto rounded-md border border-slate-700 bg-black p-4 font-semibold leading-snug text-white whitespace-pre-wrap"
            >
              {scriptText}
            </div>
          )}

          {pronunciation && (
            <div className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-amber-200">
              <strong>Pronunciation Hints:</strong> {pronunciation}
            </div>
          )}

          {interviewQuestions.length > 0 && (
            <div className="rounded border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] space-y-1">
              <div className="font-semibold text-blue-300">Host Interview Questions</div>
              {interviewQuestions.map((q, i) => (
                <div key={i} className="text-slate-300">
                  • {q}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="text-[11px] text-slate-400">
            Powered by <strong>Ollama qwen3.5</strong>. AI suggestions remain private until you click Approve to Teleprompter.
          </div>
          <form onSubmit={handleRunAiProducer} className="space-y-2">
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as typeof taskType)}
              className="console-well w-full rounded px-2.5 py-2 text-white"
            >
              <option value="dj_intro" className="bg-slate-900">Generate DJ Intro & Track Transition</option>
              <option value="rundown" className="bg-slate-900">Build Show Rundown</option>
              <option value="talking_points" className="bg-slate-900">Generate Host Talking Points</option>
              <option value="interview_questions" className="bg-slate-900">Draft Guest Interview Questions</option>
              <option value="countdown_commentary" className="bg-slate-900">Draft Countdown Commentary</option>
              <option value="artist_bio" className="bg-slate-900">Summarize Verified Artist Bio</option>
              <option value="commercial_script" className="bg-slate-900">Write Commercial Break Read</option>
              <option value="captions_summary" className="bg-slate-900">Create Closed Captions / Show Notes</option>
              <option value="post_show_report" className="bg-slate-900">Generate Post-Show Report</option>
              <option value="promo_copy" className="bg-slate-900">Draft Show Promo Copy</option>
            </select>
            <textarea
              rows={2}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Producer brief, guest name, or segment context..."
              className="console-well w-full rounded px-2.5 py-2 text-white"
            />
            <button
              type="submit"
              disabled={generating}
              className="tactile-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded py-2 font-semibold text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? 'Consulting Ollama qwen3.5...' : 'Generate Producer Brief'}
            </button>
          </form>

          {aiSourceNotice && (
            <div className="rounded border border-amber-500/40 bg-amber-950/30 p-2 text-[10px] text-amber-200">
              {aiSourceNotice}
            </div>
          )}

          {aiResult && (
            <div className="space-y-2 rounded-md border border-slate-800 bg-slate-950/80 p-3 max-h-60 overflow-y-auto">
              <div className="font-bold text-violet-300">{aiResult.headline}</div>
              <p className="text-[11px] text-slate-200 whitespace-pre-wrap">
                {aiResult.teleprompterScript}
              </p>
              {aiResult.bulletPoints.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-slate-300 space-y-0.5">
                  {aiResult.bulletPoints.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => {
                  setScriptText(
                    `${aiResult.teleprompterScript}\n\n[TALKING POINTS]\n${aiResult.bulletPoints.map((b) => `• ${b}`).join('\n')}`,
                  );
                  setRailTab('teleprompter');
                  onToast('Approved AI Producer script pushed to private Teleprompter');
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-emerald-600 py-1.5 font-semibold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" /> Approve to Private Teleprompter
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
