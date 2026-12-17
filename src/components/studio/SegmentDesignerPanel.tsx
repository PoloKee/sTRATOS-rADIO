import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Save,
  Trash2,
  Tv,
} from 'lucide-react';
import type {
  SegmentElement,
  SegmentElementType,
  SegmentTemplate,
} from '../../types/studio';

const ELEMENT_PALETTE: { type: SegmentElementType; label: string; defaultText: string }[] = [
  { type: 'lower_third', label: 'Lower Third', defaultText: 'LIVE SHOW SEGMENT · POLO ENERGY' },
  { type: 'host_nameplate', label: 'Host Nameplate', defaultText: 'HOST · STUDIO A' },
  { type: 'artist_card', label: 'Artist Info Card', defaultText: 'FEATURED ARTIST SPOTLIGHT' },
  { type: 'news_ticker', label: 'News Ticker', defaultText: 'POLO ENERGY GLOBAL BROADCAST TICKER' },
  { type: 'scrolling_announcement', label: 'Scrolling Banner', defaultText: 'SUBMIT YOUR MUSIC AT POLO1ENERGY@GMAIL.COM' },
  { type: 'breaking_news', label: 'Breaking News Bar', defaultText: 'BREAKING MUSIC UPDATE' },
  { type: 'sponsor_logo', label: 'Sponsor Bug', defaultText: 'SPONSORED BY POLO ENERGY' },
  { type: 'countdown_timer', label: 'Countdown Timer', defaultText: '00:03:00 REMAINING' },
  { type: 'live_clock', label: 'Live Clock', defaultText: 'LIVE UTC CLOCK' },
  { type: 'audio_visualizer', label: 'Audio Visualizer', defaultText: 'REACTIVE AUDIO BAR' },
  { type: 'audience_comments', label: 'Audience Comments', defaultText: 'LIVE VIEWER COMMENTS' },
  { type: 'poll_results', label: 'Poll Results Box', defaultText: 'AUDIENCE VOTE STANDINGS' },
  { type: 'upcoming_banner', label: 'Upcoming Segment', defaultText: 'COMING UP NEXT...' },
  { type: 'animated_text', label: 'Animated Title', defaultText: 'TONIGHT ON POLO TV' },
  { type: 'transparent_overlay', label: 'Transparent Frame', defaultText: 'BROADCAST SAFE FRAME' },
];

interface SegmentDesignerPanelProps {
  templates: SegmentTemplate[];
  activeTemplateId: number | null;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onRefresh: () => Promise<void>;
  onApplyLiveTemplate: (templateId: number | null) => Promise<void>;
  onToast: (msg: string) => void;
}

export const SegmentDesignerPanel: React.FC<SegmentDesignerPanelProps> = ({
  templates,
  activeTemplateId,
  getAuthHeaders,
  onRefresh,
  onApplyLiveTemplate,
  onToast,
}) => {
  const [selectedId, setSelectedId] = useState<number>(activeTemplateId || templates[0]?.id || 0);
  const [templateName, setTemplateName] = useState('');
  const [templateType, setTemplateType] = useState('talk_show');
  const [bgColor, setBgColor] = useState('#090D16');
  const [elements, setElements] = useState<SegmentElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const found = templates.find((t) => t.id === selectedId) || templates[0];
    if (found) {
      setSelectedId(found.id);
      setTemplateName(found.name);
      setTemplateType(found.templateType);
      setBgColor(found.backgroundColor || '#090D16');
      setElements(found.elements || []);
      setSelectedElementId(found.elements?.[0]?.id || null);
    }
  }, [selectedId, templates]);

  const activeEl = elements.find((el) => el.id === selectedElementId) || null;

  const handleAddBlock = (item: (typeof ELEMENT_PALETTE)[number]) => {
    const id = `el-${Date.now().toString(36)}`;
    const next: SegmentElement = {
      id,
      type: item.type,
      label: item.label,
      x: 10,
      y: 16 + ((elements.length * 10) % 60),
      width: 44,
      height: 12,
      text: item.defaultText,
      bgColor: '#0F172A',
      textColor: '#F8FAFC',
      accentColor: '#3B82F6',
      opacity: 0.94,
      animation: 'slide_up',
      visible: true,
    };
    setElements((prev) => [...prev, next]);
    setSelectedElementId(id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100 - dragOffset.current.dx;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100 - dragOffset.current.dy;
    setElements((prev) =>
      prev.map((el) =>
        el.id === draggingId
          ? {
              ...el,
              x: Math.max(0, Math.min(100 - el.width, Math.round(rawX))),
              y: Math.max(0, Math.min(100 - el.height, Math.round(rawY))),
            }
          : el,
      ),
    );
  };

  const handleSaveTemplate = async (asDuplicate = false) => {
    try {
      const headers = await getAuthHeaders();
      const url = asDuplicate || !selectedId ? '/api/studio/segments' : `/api/studio/segments/${selectedId}`;
      const method = asDuplicate || !selectedId ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          name: asDuplicate ? `${templateName} (Copy)` : templateName,
          templateType,
          backgroundColor: bgColor,
          elements,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save template');
      await onRefresh();
      if (json.template?.id) setSelectedId(json.template.id);
      onToast(asDuplicate ? 'Duplicated segment template' : 'Saved segment template changes');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ name: templateName, templateType, backgroundColor: bgColor, elements }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported segment template JSON');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Palette & Templates */}
      <div className="space-y-4 lg:col-span-3">
        <div className="console-panel rounded-lg p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-blue-400">
            Starter & Custom Templates
          </div>
          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs ${
                  selectedId === t.id
                    ? 'bg-blue-600/20 border border-blue-500/40 text-white'
                    : 'bg-slate-900/60 text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate font-medium">{t.name}</span>
                {activeTemplateId === t.id && (
                  <span className="text-[10px] font-mono text-red-400">LIVE</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="console-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Layers className="h-3.5 w-3.5 text-blue-400" />
            Add Overlay Element
          </div>
          <div className="grid grid-cols-1 gap-1.5 max-h-72 overflow-y-auto pr-1">
            {ELEMENT_PALETTE.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => handleAddBlock(item)}
                className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-blue-500/50 hover:text-white"
              >
                <span>{item.label}</span>
                <Plus className="h-3.5 w-3.5 text-blue-400" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Drag-and-Drop 16:9 Visual Stage */}
      <div className="console-panel rounded-lg p-5 space-y-4 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            className="console-well rounded-md px-3 py-1.5 text-sm font-bold text-white"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveTemplate(false)}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Save className="h-3.5 w-3.5 text-blue-400" /> Save
            </button>
            <button
              type="button"
              onClick={() => void handleSaveTemplate(true)}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-200"
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-200"
            >
              <Download className="h-3.5 w-3.5" /> Export
            </button>
            <button
              type="button"
              onClick={() => void onApplyLiveTemplate(selectedId)}
              className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Tv className="h-3.5 w-3.5" /> Apply to Live
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Drag any graphic layer directly on the 16:9 television canvas to reposition overlays.
        </p>

        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingId(null)}
          onPointerLeave={() => setDraggingId(null)}
          className="relative aspect-video w-full overflow-hidden rounded-md border border-slate-700 select-none"
          style={{ backgroundColor: bgColor }}
        >
          {elements.map((el) => (
            <div
              key={el.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedElementId(el.id);
                setDraggingId(el.id);
                if (stageRef.current) {
                  const rect = stageRef.current.getBoundingClientRect();
                  const curPctX = ((e.clientX - rect.left) / rect.width) * 100;
                  const curPctY = ((e.clientY - rect.top) / rect.height) * 100;
                  dragOffset.current = { dx: curPctX - el.x, dy: curPctY - el.y };
                }
              }}
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                opacity: el.visible ? el.opacity : 0.25,
                backgroundColor: el.type === 'transparent_overlay' ? 'transparent' : el.bgColor,
                borderColor:
                  selectedElementId === el.id ? '#FACC15' : el.accentColor,
                color: el.textColor,
              }}
              className="absolute cursor-move rounded border-2 px-2.5 py-1.5 text-xs font-semibold shadow-md transition-shadow"
            >
              <div className="truncate">{el.text}</div>
              <div className="text-[9px] font-mono opacity-75">{el.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Layer Inspector */}
      <div className="console-panel rounded-lg p-4 space-y-4 lg:col-span-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
          Block Properties Inspector
        </div>

        {activeEl ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">{activeEl.label}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, visible: !x.visible } : x,
                      ),
                    )
                  }
                  className="rounded p-1 bg-slate-800 text-slate-300 hover:text-white"
                >
                  {activeEl.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) => prev.filter((x) => x.id !== activeEl.id));
                    setSelectedElementId(null);
                  }}
                  className="rounded p-1 bg-rose-950/60 text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-slate-400">On-Screen Text</label>
              <input
                type="text"
                value={activeEl.text}
                onChange={(e) =>
                  setElements((prev) =>
                    prev.map((x) =>
                      x.id === activeEl.id ? { ...x, text: e.target.value } : x,
                    ),
                  )
                }
                className="console-well w-full rounded px-2.5 py-1.5 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-400">Width %</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={activeEl.width}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, width: Number(e.target.value) } : x,
                      ),
                    )
                  }
                  className="console-well w-full rounded px-2 py-1 text-white font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Height %</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={activeEl.height}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, height: Number(e.target.value) } : x,
                      ),
                    )
                  }
                  className="console-well w-full rounded px-2 py-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Fill</label>
                <input
                  type="color"
                  value={activeEl.bgColor}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, bgColor: e.target.value } : x,
                      ),
                    )
                  }
                  className="h-8 w-full cursor-pointer rounded bg-transparent"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Accent</label>
                <input
                  type="color"
                  value={activeEl.accentColor}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, accentColor: e.target.value } : x,
                      ),
                    )
                  }
                  className="h-8 w-full cursor-pointer rounded bg-transparent"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Text</label>
                <input
                  type="color"
                  value={activeEl.textColor}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((x) =>
                        x.id === activeEl.id ? { ...x, textColor: e.target.value } : x,
                      ),
                    )
                  }
                  className="h-8 w-full cursor-pointer rounded bg-transparent"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-slate-400">Opacity ({Math.round(activeEl.opacity * 100)}%)</label>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={activeEl.opacity}
                onChange={(e) =>
                  setElements((prev) =>
                    prev.map((x) =>
                      x.id === activeEl.id ? { ...x, opacity: Number(e.target.value) } : x,
                    ),
                  )
                }
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-400">Entrance Animation</label>
              <select
                value={activeEl.animation}
                onChange={(e) =>
                  setElements((prev) =>
                    prev.map((x) =>
                      x.id === activeEl.id
                        ? { ...x, animation: e.target.value as SegmentElement['animation'] }
                        : x,
                    ),
                  )
                }
                className="console-well w-full rounded px-2.5 py-1.5 text-white"
              >
                <option value="slide_up" className="bg-slate-900">Slide Up</option>
                <option value="fade_in" className="bg-slate-900">Fade In</option>
                <option value="marquee" className="bg-slate-900">Marquee Scroll</option>
                <option value="pulse" className="bg-slate-900">Live Pulse</option>
                <option value="none" className="bg-slate-900">None</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            Click any block on the canvas to edit text, size, colors, and animation.
          </div>
        )}
      </div>
    </div>
  );
};
