import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ChevronRight,
  Flame,
  Plus,
  RefreshCw,
  Sparkles,
  Tv,
  Vote,
} from 'lucide-react';
import type { CountdownEntry, CountdownShow } from '../../types/studio';

const COUNTDOWN_FORMATS = [
  'Top 10 Countdown',
  'Top 20 Countdown',
  'Top 40 Countdown',
  'Top 100 Countdown',
  'Best of the Week',
  'Artist Spotlight',
  'New Music Friday',
  'Independent Artist Countdown',
  'AI Music Countdown',
  'R&B and Neo-Soul Countdown',
  'Throwback Countdown',
  "Listener's Choice Awards",
  'Battle of the Artists',
  'Christmas Music Countdown',
  'Song of the Year',
];

interface CountdownBuilderPanelProps {
  shows: CountdownShow[];
  activeCountdownId: number | null;
  activePosition: number | null;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onRefresh: () => Promise<void>;
  onLaunchLivePosition: (showId: number, position: number) => Promise<void>;
  onToast: (msg: string) => void;
}

export const CountdownBuilderPanel: React.FC<CountdownBuilderPanelProps> = ({
  shows,
  activeCountdownId,
  activePosition,
  getAuthHeaders,
  onRefresh,
  onLaunchLivePosition,
  onToast,
}) => {
  const [selectedId, setSelectedId] = useState<number>(
    activeCountdownId || shows[0]?.id || 0,
  );
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [showType, setShowType] = useState(COUNTDOWN_FORMATS[0]);
  const [hostName, setHostName] = useState('Polo Energy Live Host');
  const [rankingMode, setRankingMode] = useState<'weighted_hybrid' | 'votes' | 'streams' | 'manual'>('weighted_hybrid');
  const [voteWeight, setVoteWeight] = useState(50);
  const [streamWeight, setStreamWeight] = useState(50);
  const [autoPopulate, setAutoPopulate] = useState(true);
  const [trackLimit, setTrackLimit] = useState(10);

  // Add entry state
  const [newPos, setNewPos] = useState(1);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newCommentary, setNewCommentary] = useState('');
  const [newAdBreak, setNewAdBreak] = useState(false);

  const selectedShow = useMemo(
    () => shows.find((s) => s.id === selectedId) || shows[0] || null,
    [shows, selectedId],
  );

  const sortedEntries = useMemo(
    () => [...(selectedShow?.entries || [])].sort((a, b) => b.position - a.position),
    [selectedShow],
  );

  const handleCreateShow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/countdowns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title,
          showType,
          hostName,
          rankingMode,
          voteWeightPercent: voteWeight,
          streamWeightPercent: streamWeight,
          autoPopulateFromTopTracks: autoPopulate,
          trackLimit,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create show');
      setTitle('');
      await onRefresh();
      if (json.show?.id) setSelectedId(json.show.id);
      onToast(`Created countdown "${json.show?.title}"`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Failed to create countdown show');
    } finally {
      setCreating(false);
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShow || !newTitle.trim() || !newArtist.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/countdowns/${selectedShow.id}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          position: newPos,
          trackTitle: newTitle,
          artistName: newArtist,
          commentaryScript: newCommentary,
          commercialBreakAfter: newAdBreak,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add entry');
      setNewTitle('');
      setNewArtist('');
      setNewCommentary('');
      await onRefresh();
      onToast(`Added #${newPos} "${newTitle}" to countdown`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Failed to add countdown entry');
    }
  };

  const handleRecalculate = async () => {
    if (!selectedShow) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/countdowns/${selectedShow.id}/recalculate`, {
        method: 'POST',
        headers,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Recalculation failed');
      await onRefresh();
      onToast('Countdown rankings updated strictly from verified DB votes & streams');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Recalculation failed');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Create Countdown Show + Existing Shows List */}
      <div className="space-y-5 lg:col-span-5">
        <div className="console-panel rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Countdown Show Builder
              </h3>
              <p className="text-xs text-slate-400">
                Build TV-quality Top 10, Top 40, Spotlight & Awards countdowns
              </p>
            </div>
            <Award className="h-5 w-5 text-amber-400" />
          </div>

          <form onSubmit={handleCreateShow} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Show Name</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Friday Night Global Top 20"
                className="console-well w-full rounded-md px-3 py-2 text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Show Format</label>
                <select
                  value={showType}
                  onChange={(e) => setShowType(e.target.value)}
                  className="console-well w-full rounded-md px-2.5 py-2 text-white"
                >
                  {COUNTDOWN_FORMATS.map((f) => (
                    <option key={f} value={f} className="bg-slate-900">
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Host Name</label>
                <input
                  type="text"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Ranking Engine</label>
                <select
                  value={rankingMode}
                  onChange={(e) => setRankingMode(e.target.value as typeof rankingMode)}
                  className="console-well w-full rounded-md px-2 py-2 text-white"
                >
                  <option value="weighted_hybrid" className="bg-slate-900">Weighted Hybrid</option>
                  <option value="votes" className="bg-slate-900">Listener Votes Only</option>
                  <option value="streams" className="bg-slate-900">Verified Streams Only</option>
                  <option value="manual" className="bg-slate-900">Manual Curation</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Votes Wt %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={voteWeight}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVoteWeight(v);
                    setStreamWeight(Math.max(0, 100 - v));
                  }}
                  className="console-well w-full rounded-md px-2.5 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Streams Wt %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={streamWeight}
                  onChange={(e) => setStreamWeight(Number(e.target.value))}
                  className="console-well w-full rounded-md px-2.5 py-2 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={autoPopulate}
                  onChange={(e) => setAutoPopulate(e.target.checked)}
                />
                Auto-populate from verified broadcasting tracks
              </label>
              {autoPopulate && (
                <input
                  type="number"
                  min={3}
                  max={40}
                  value={trackLimit}
                  onChange={(e) => setTrackLimit(Number(e.target.value))}
                  className="console-well w-16 rounded px-2 py-1 text-center font-mono text-white"
                  title="Tracks count"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={creating}
              className="tactile-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-md py-2.5 font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Building Countdown...' : 'Create Countdown Show'}
            </button>
          </form>
        </div>

        <div className="console-panel rounded-lg p-5 space-y-3">
          <h4 className="font-display text-lg font-bold text-white">Saved Countdown Shows</h4>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {shows.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left text-xs ${
                  selectedShow?.id === s.id
                    ? 'border-amber-400/70 bg-amber-500/10 text-white'
                    : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{s.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {s.showType} · {s.entries?.length || 0} entries · {s.rankingMode}
                  </div>
                </div>
                {activeCountdownId === s.id && (
                  <span className="rounded bg-red-600/20 border border-red-500/50 px-2 py-0.5 font-mono text-[10px] font-bold text-red-400 shrink-0">
                    ON AIR
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Countdown Entries & Live Presentation Advance Deck */}
      <div className="console-panel rounded-lg p-5 space-y-5 lg:col-span-7">
        {selectedShow ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  {selectedShow.showType} · Host: {selectedShow.hostName}
                </div>
                <h3 className="font-display text-3xl font-bold text-white">{selectedShow.title}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRecalculate()}
                  className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-200"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-blue-400" />
                  Recalculate Rankings
                </button>
                {sortedEntries[0] && (
                  <button
                    type="button"
                    onClick={() =>
                      void onLaunchLivePosition(selectedShow.id, sortedEntries[0].position)
                    }
                    className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    Send to Live TV Engine
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {sortedEntries.map((entry: CountdownEntry) => {
                const isLivePos =
                  activeCountdownId === selectedShow.id && activePosition === entry.position;
                const delta =
                  entry.prevPosition !== null ? entry.prevPosition - entry.position : 0;

                return (
                  <div
                    key={entry.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 ${
                      isLivePos
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-slate-800 bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md bg-slate-950 border border-slate-700 font-mono font-bold text-amber-400">
                        <span className="text-base leading-none">#{entry.position}</span>
                        {entry.isNewEntry ? (
                          <span className="text-[9px] text-emerald-400">NEW</span>
                        ) : delta > 0 ? (
                          <span className="inline-flex items-center text-[9px] text-emerald-400">
                            <ArrowUp className="h-2.5 w-2.5" />
                            {delta}
                          </span>
                        ) : delta < 0 ? (
                          <span className="inline-flex items-center text-[9px] text-rose-400">
                            <ArrowDown className="h-2.5 w-2.5" />
                            {Math.abs(delta)}
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-500">—</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">
                          {entry.trackTitle}
                        </div>
                        <div className="truncate text-xs text-slate-300">
                          {entry.artistName} · {entry.weeksOnChart} wks on chart
                          {entry.commercialBreakAfter ? ' · [Ad Break After]' : ''}
                        </div>
                        {entry.commentaryScript && (
                          <div className="mt-1 truncate text-[11px] text-slate-400">
                            Script: {entry.commentaryScript}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      <div className="text-right font-mono tabular-nums text-[11px] text-slate-400">
                        <div className="text-blue-300 inline-flex items-center gap-1">
                          <Vote className="h-3 w-3" /> {entry.votesCount}
                        </div>
                        <div>{entry.streamsScore.toLocaleString()} plays</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void onLaunchLivePosition(selectedShow.id, entry.position)
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
                          isLivePos
                            ? 'bg-amber-400 text-slate-950'
                            : 'tactile-btn text-slate-100'
                        }`}
                      >
                        {isLivePos ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> On Air Now
                          </>
                        ) : (
                          <>
                            Cue Live <ChevronRight className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Add Chart Position */}
            <form
              onSubmit={handleAddEntry}
              className="console-well rounded-md p-4 space-y-3 text-xs"
            >
              <div className="font-semibold text-white flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                Add Custom Entry to "{selectedShow.title}"
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newPos}
                  onChange={(e) => setNewPos(Number(e.target.value))}
                  placeholder="Rank"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-white font-mono sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Song Title"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-white sm:col-span-5"
                />
                <input
                  type="text"
                  required
                  value={newArtist}
                  onChange={(e) => setNewArtist(e.target.value)}
                  placeholder="Artist Name"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-white sm:col-span-5"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                <input
                  type="text"
                  value={newCommentary}
                  onChange={(e) => setNewCommentary(e.target.value)}
                  placeholder="Host commentary / teleprompter cue..."
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-white sm:col-span-7"
                />
                <label className="flex items-center gap-1.5 text-slate-300 sm:col-span-3">
                  <input
                    type="checkbox"
                    checked={newAdBreak}
                    onChange={(e) => setNewAdBreak(e.target.checked)}
                  />
                  Ad break after
                </label>
                <button
                  type="submit"
                  className="tactile-btn-primary rounded py-2 font-semibold text-white sm:col-span-2"
                >
                  Add Rank
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="py-12 text-center text-sm text-slate-400">
            Select or create a Countdown Show on the left to manage chart positions.
          </div>
        )}
      </div>
    </div>
  );
};
