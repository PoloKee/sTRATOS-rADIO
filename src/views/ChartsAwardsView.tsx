import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Flame,
  Megaphone,
  MessageSquare,
  Newspaper,
  Play,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import { StudioArtwork } from '../components/StudioArtwork';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface ChartsAwardsViewProps {
  initialTab?: string;
}

const PROMO_TIERS = [
  {
    name: 'Featured Artist Placement (7 Days)',
    price: 149,
    audience: 'For emerging independent artists',
    summary: 'Clearly labeled sponsored showcase in the Artist Directory and Genre Carousel for 7 days.',
  },
  {
    name: 'Sponsored Station Spotlight',
    price: 249,
    audience: 'For targeted genre launches',
    summary: 'Sponsored presenter callout and highlighted listing on your chosen Polo Energy genre channel.',
  },
  {
    name: 'Global Release Premiere Campaign',
    price: 399,
    audience: 'For scheduled single or EP drops',
    summary: 'Dedicated countdown slot on AI Music Premieres plus Newsroom release bulletin.',
  },
  {
    name: 'Homepage Marquee Feature',
    price: 499,
    audience: 'For flagship album campaigns',
    summary: 'Sponsored marquee feature across the global homepage with full analytics reporting.',
  },
  {
    name: 'Sponsored Editorial Interview',
    price: 199,
    audience: 'For story-driven creator profiles',
    summary: 'Published producer/artist Q&A in the Polo Energy Newsroom clearly labeled as Sponsored.',
  },
  {
    name: 'Music Video Network Spotlight',
    price: 299,
    audience: 'For 4K AI visualizers & music films',
    summary: 'Lead placement inside the Polo Energy Music Video Network for 14 days.',
  },
];

export const ChartsAwardsView: React.FC<ChartsAwardsViewProps> = ({
  initialTab = 'charts',
}) => {
  const { data, apiFetch, playTrack, refreshData, showToast } = useRadio();
  const { firebaseUser, signInWithGoogle } = useAuth();
  const { queueFormEmailToPoloEnergy } = useGmail();

  const [tab, setTab] = useState<'charts' | 'awards' | 'community' | 'marketplace'>(
    initialTab === 'awards' || initialTab === 'community' || initialTab === 'marketplace'
      ? initialTab
      : 'charts',
  );
  const [chartType, setChartType] = useState<'songs' | 'artists' | 'producers'>('songs');
  const [genreFilter, setGenreFilter] = useState('All');

  // Community new post state
  const [postType, setPostType] = useState<'collab' | 'discussion' | 'challenge'>('collab');
  const [postTitle, setPostTitle] = useState('');
  const [postGenre, setPostGenre] = useState('Electronic');
  const [postBody, setPostBody] = useState('');
  const [posting, setPosting] = useState(false);

  // Promotion booking state
  const [promoPkg, setPromoPkg] = useState(PROMO_TIERS[0].name);
  const [promoArtist, setPromoArtist] = useState('');
  const [promoStationId, setPromoStationId] = useState<string>('');
  const [promoNotes, setPromoNotes] = useState('');
  const [promoSubmitting, setPromoSubmitting] = useState(false);

  const tracks = useMemo(
    () =>
      (data?.tracks || [])
        .filter((t) => t.submissionStatus === 'broadcasting')
        .sort((a, b) => b.playsCount - a.playsCount),
    [data],
  );

  const genres = useMemo(
    () => ['All', ...Array.from(new Set(tracks.map((t) => t.genre))).sort()],
    [tracks],
  );

  const filteredSongs = useMemo(
    () => (genreFilter === 'All' ? tracks : tracks.filter((t) => t.genre === genreFilter)),
    [tracks, genreFilter],
  );

  const topArtists = useMemo(
    () => [...(data?.artists || [])].sort((a, b) => b.monthlyListeners - a.monthlyListeners),
    [data],
  );

  const topProducers = useMemo(
    () => [...(data?.producers || [])].sort((a, b) => b.radioPlacements - a.radioPlacements),
    [data],
  );

  const awardsByCategory = useMemo(() => {
    const map = new Map<string, typeof data extends null ? never : NonNullable<typeof data>['awardsNominees']>();
    for (const nom of data?.awardsNominees || []) {
      const list = map.get(nom.category) || [];
      list.push(nom);
      map.set(nom.category, list);
    }
    return Array.from(map.entries());
  }, [data]);

  const votedMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of data?.userVotes || []) {
      map.set(v.category, v.nomineeId);
    }
    return map;
  }, [data]);

  const handleVote = async (nomineeId: number) => {
    if (!firebaseUser) {
      showToast('Sign in to cast your verified vote in the AI Music Awards.');
      await signInWithGoogle();
      return;
    }
    try {
      await apiFetch('/api/awards/vote', {
        method: 'POST',
        body: JSON.stringify({ nomineeId }),
      });
      showToast('Your verified award vote has been recorded.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to record vote.');
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      showToast('Sign in to publish on the Community & Collaboration Board.');
      await signInWithGoogle();
      return;
    }
    setPosting(true);
    try {
      const titleVal = postTitle;
      const genreVal = postGenre;
      const bodyVal = postBody;
      await apiFetch('/api/community', {
        method: 'POST',
        body: JSON.stringify({
          postType,
          title: titleVal,
          genre: genreVal,
          body: bodyVal,
        }),
      });
      setPostTitle('');
      setPostBody('');
      showToast('Published to the Polo Energy Community Board.');
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Community Board Post',
        subject: `[Polo Energy Community] ${titleVal}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          'Post Type': postType,
          Title: titleVal,
          Genre: genreVal,
          Body: bodyVal,
          Author: firebaseUser?.displayName || firebaseUser?.email || 'Member',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setPosting(false);
    }
  };

  const handleLikePost = async (id: number) => {
    if (!firebaseUser) {
      showToast('Sign in to endorse community posts.');
      return;
    }
    try {
      await apiFetch(`/api/community/${id}/like`, { method: 'POST' });
      await refreshData();
    } catch {
      // ignore
    }
  };

  const handleBookPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      showToast('Sign in to book an Artist Promotion campaign.');
      await signInWithGoogle();
      return;
    }
    setPromoSubmitting(true);
    try {
      const artistVal = promoArtist || data?.user?.displayName || 'Artist';
      const pkgVal = promoPkg;
      const notesVal = promoNotes;
      await apiFetch('/api/promotions', {
        method: 'POST',
        body: JSON.stringify({
          artistName: artistVal,
          packageType: pkgVal,
          targetStationId: promoStationId ? Number(promoStationId) : null,
          notes: notesVal,
        }),
      });
      setPromoArtist('');
      setPromoNotes('');
      showToast('Promotional campaign submitted for compliance review.');
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Artist Promotion Campaign Booking',
        subject: `[Polo Energy Promotion] ${pkgVal} — ${artistVal}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          'Artist Name': artistVal,
          Package: pkgVal,
          Notes: notesVal || 'None provided',
          'Account Email': firebaseUser?.email || 'Authenticated Artist',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to submit promotion request.');
    } finally {
      setPromoSubmitting(false);
    }
  };

  const newsPosts = useMemo(
    () => (data?.communityPosts || []).filter((p) => p.postType === 'news'),
    [data],
  );
  const boardPosts = useMemo(
    () =>
      (data?.communityPosts || []).filter((p) =>
        ['collab', 'discussion', 'challenge', 'event', 'takeover'].includes(p.postType),
      ),
    [data],
  );

  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  return (
    <div className="mx-auto max-w-[1380px] space-y-8 px-5 py-10 pb-28 sm:px-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-medium text-blue-400">
            {cms.chartsPageEyebrow}
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white sm:text-5xl">
            {tab === 'charts' && cms.chartsPageTitle}
            {tab === 'awards' && 'Annual AI Music Awards'}
            {tab === 'community' && 'Newsroom & Creator Community'}
            {tab === 'marketplace' && 'Artist Promotion Marketplace'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
          {(
            [
              { id: 'charts', label: 'Global Charts' },
              { id: 'awards', label: 'AI Music Awards' },
              { id: 'community', label: 'Newsroom & Community' },
              { id: 'marketplace', label: 'Promotion Marketplace' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: GLOBAL CHARTS */}
      {tab === 'charts' && (
        <div className="space-y-6">
          <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
            <div className="flex items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
              {(
                [
                  { id: 'songs', label: 'Top AI Songs' },
                  { id: 'artists', label: 'Top AI Artists' },
                  { id: 'producers', label: 'Top Producers' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChartType(c.id)}
                  className={`rounded-sm px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                    chartType === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>Methodology: Audited broadcast plays + verified listener saves (no paid chart inflation).</span>
              {chartType === 'songs' && (
                <select
                  aria-label="Filter chart by genre"
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="rounded-md border border-slate-700 bg-[#070A11] px-2.5 py-1.5 text-slate-200"
                >
                  {genres.map((g) => (
                    <option key={g} value={g}>
                      {g === 'All' ? 'All Genres' : g}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="console-panel overflow-x-auto rounded-lg">
            {chartType === 'songs' && (
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="py-3.5 pl-5 pr-3 w-16">Rank</th>
                    <th className="px-3 py-3.5">Track & Artist</th>
                    <th className="px-3 py-3.5">Genre</th>
                    <th className="px-3 py-3.5 text-right">Broadcast Plays</th>
                    <th className="px-3 py-3.5 text-right">Favorites</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Stream</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredSongs.map((track, idx) => (
                    <tr key={track.id} className="hover:bg-slate-800/35">
                      <td className="py-3 pl-5 pr-3 font-mono text-base font-semibold text-blue-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-white">{track.title}</div>
                        <div className="text-xs text-slate-400">
                          {track.artistName}
                          {track.producerName ? ` · Prod. ${track.producerName}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-300">{track.genre}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-200 tabular-nums">
                        {track.playsCount.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {track.favoritesCount.toLocaleString()}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => playTrack(track)}
                          className="tactile-btn inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Play className="h-3 w-3" />
                          Play
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {chartType === 'artists' && (
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="py-3.5 pl-5 pr-3 w-16">Rank</th>
                    <th className="px-3 py-3.5">Artist</th>
                    <th className="px-3 py-3.5">Region & Genres</th>
                    <th className="px-3 py-3.5 text-right">Monthly Listeners</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Followers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {topArtists.map((artist, idx) => (
                    <tr key={artist.id} className="hover:bg-slate-800/35">
                      <td className="py-3.5 pl-5 pr-3 font-mono text-base font-semibold text-blue-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-white">
                        {artist.name}
                        {artist.artistOfTheWeek && (
                          <span className="ml-2 text-xs font-normal text-blue-400">
                            · Polo Energy Spotlight
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-400">
                        {artist.region} · {artist.genres}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-200 tabular-nums">
                        {artist.monthlyListeners.toLocaleString()}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {artist.followersCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {chartType === 'producers' && (
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="py-3.5 pl-5 pr-3 w-16">Rank</th>
                    <th className="px-3 py-3.5">Producer</th>
                    <th className="px-3 py-3.5">Specialties</th>
                    <th className="px-3 py-3.5 text-right">Radio Placements</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Catalog Beats</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {topProducers.map((prod, idx) => (
                    <tr key={prod.id} className="hover:bg-slate-800/35">
                      <td className="py-3.5 pl-5 pr-3 font-mono text-base font-semibold text-violet-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-white">{prod.name}</td>
                      <td className="px-3 py-3.5 text-xs text-slate-400">{prod.specialties}</td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-200 tabular-nums">
                        {prod.radioPlacements}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {prod.beatsCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ANNUAL AI MUSIC AWARDS */}
      {tab === 'awards' && (
        <div className="space-y-6">
          <div className="console-panel-double flex flex-wrap items-center justify-between gap-4 rounded-lg p-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
                <Trophy className="h-4 w-4" />
                Polo Energy AI Radio Platform · Annual AI Music Awards Ballot
              </div>
              <h2 className="mt-1 font-display text-3xl font-bold text-white">
                Cast One Verified Vote Per Category
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Votes are persisted in PostgreSQL and tied to authenticated member accounts to prevent automated ballot stuffing.
              </p>
            </div>
            <div className="font-mono text-xs text-slate-300 tabular-nums">
              {awardsByCategory.length} Active Award Categories
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {awardsByCategory.map(([category, nominees]) => {
              const userChoiceId = votedMap.get(category);
              const totalVotes = nominees.reduce((sum, n) => sum + n.votesCount, 0) || 1;
              return (
                <div key={category} className="console-panel rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-blue-400" />
                      <h3 className="font-display text-2xl font-bold text-white">{category}</h3>
                    </div>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {totalVotes.toLocaleString()} votes
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {nominees.map((nom) => {
                      const voted = userChoiceId === nom.id;
                      const pct = Math.round((nom.votesCount / totalVotes) * 100);
                      return (
                        <div
                          key={nom.id}
                          className={`console-well rounded-md p-3.5 transition-colors ${
                            voted ? 'border-blue-500/60' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-white">
                                {nom.nomineeName}
                              </div>
                              <div className="text-xs text-slate-400">{nom.subtitle}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleVote(nom.id)}
                              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                                voted ? 'tactile-btn-primary text-white' : 'tactile-btn text-slate-200'
                              }`}
                            >
                              {voted && <Check className="h-3.5 w-3.5" />}
                              {voted ? 'Voted' : 'Vote'}
                            </button>
                          </div>
                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full bg-blue-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {nom.votesCount.toLocaleString()} ({pct}%)
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: NEWSROOM & COMMUNITY */}
      {tab === 'community' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex items-center gap-2">
              <Newspaper className="h-5 w-5 text-blue-400" />
              <h2 className="font-display text-3xl font-bold text-white">AI Artist Newsroom</h2>
            </div>

            <div className="space-y-4">
              {newsPosts.map((article) => (
                <article
                  key={article.id}
                  className="console-panel overflow-hidden rounded-lg grid grid-cols-1 sm:grid-cols-12"
                >
                  {article.mediaUrl && (
                    <div className="sm:col-span-4 min-h-[140px]">
                      <StudioArtwork
                        src={article.mediaUrl}
                        title={article.title}
                        className="h-full w-full"
                      />
                    </div>
                  )}
                  <div className={`p-5 ${article.mediaUrl ? 'sm:col-span-8' : 'sm:col-span-12'}`}>
                    <div className="text-xs text-blue-400">
                      {article.genre} · {article.scheduledDate} · {article.authorName}
                    </div>
                    <h3 className="mt-1 font-display text-2xl font-bold text-white">
                      {article.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{article.body}</p>
                    <div className="mt-4 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleLikePost(article.id)}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span className="font-mono tabular-nums">{article.likesCount}</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="pt-2 flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-violet-400" />
              <h2 className="font-display text-3xl font-bold text-white">
                Collaboration Board, Events & Discussions
              </h2>
            </div>

            <div className="space-y-3">
              {boardPosts.map((post) => (
                <div key={post.id} className="console-panel rounded-lg p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="text-violet-400 font-medium capitalize">
                      {post.postType} · {post.genre}
                    </span>
                    <span>
                      {post.authorName} · {post.scheduledDate}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-white">{post.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-300">{post.body}</p>
                  <div className="mt-3 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => void handleLikePost(post.id)}
                      className="tactile-btn inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs text-slate-200"
                    >
                      <Flame className="h-3.5 w-3.5 text-blue-400" />
                      Endorse ({post.likesCount})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Publish to Collaboration / Discussion Board */}
          <div className="lg:col-span-5">
            <form
              onSubmit={handlePublishPost}
              className="console-panel-double sticky top-20 rounded-lg p-6 space-y-4"
            >
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Post to Creator Board
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Recruit vocalists or producers, launch a beat challenge, or start an audio engineering discussion.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Board Category</label>
                <select
                  value={postType}
                  onChange={(e) => setPostType(e.target.value as 'collab' | 'discussion' | 'challenge')}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                >
                  <option value="collab">Collaboration Opportunity</option>
                  <option value="discussion">Audio & Production Discussion</option>
                  <option value="challenge">Music Challenge / Remix Contest</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Genre / Topic</label>
                <input
                  type="text"
                  required
                  value={postGenre}
                  onChange={(e) => setPostGenre(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Headline</label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Looking for R&B Vocalist for 92 BPM Track"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Details & Split Terms</label>
                <textarea
                  rows={4}
                  required
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Share BPM, key, stem clearance details, and target radio channels..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={posting}
                className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {posting ? 'Publishing...' : 'Publish Board Listing'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: ARTIST PROMOTION MARKETPLACE */}
      {tab === 'marketplace' && (
        <div className="space-y-6">
          <div className="console-panel rounded-lg p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <Megaphone className="h-4 w-4" />
              Editorial Firewall Guarantee
            </div>
            <p className="mt-1.5 text-sm text-slate-300">
              Paid promotional packages are strictly labeled as <strong>Sponsored Placement</strong> and never influence organic chart rankings, editorial Polo Energy or AI Artist of the Month selections, or AI Music Awards outcomes.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {PROMO_TIERS.map((tier) => {
                const selected = promoPkg === tier.name;
                return (
                  <div
                    key={tier.name}
                    onClick={() => setPromoPkg(tier.name)}
                    className={`console-panel cursor-pointer rounded-lg p-5 flex flex-col justify-between transition-colors ${
                      selected ? 'border-blue-500/80' : 'hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="text-xs text-slate-400">{tier.audience}</div>
                      <h3 className="mt-1 font-display text-2xl font-bold text-white">
                        {tier.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{tier.summary}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                      <span className="font-mono text-xl font-semibold text-white tabular-nums">
                        ${tier.price}
                      </span>
                      <span className="text-xs font-medium text-blue-400">
                        {selected ? 'Selected' : 'Select Package'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleBookPromotion}
              className="console-panel-double rounded-lg p-6 lg:col-span-5 h-fit space-y-4"
            >
              <h3 className="font-display text-2xl font-bold text-white">
                Request Promotional Campaign
              </h3>
              <div className="console-well rounded-md p-3 text-xs text-slate-300">
                Selected Package: <strong className="text-white">{promoPkg}</strong>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Artist / Label Name</label>
                <input
                  type="text"
                  required
                  value={promoArtist}
                  onChange={(e) => setPromoArtist(e.target.value)}
                  placeholder="Enter artist or project name"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Target Station (Optional)</label>
                <select
                  value={promoStationId}
                  onChange={(e) => setPromoStationId(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                >
                  <option value="">Network-Wide Placement</option>
                  {(data?.stations || []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.genre})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Campaign Goals & Release Date</label>
                <textarea
                  rows={3}
                  value={promoNotes}
                  onChange={(e) => setPromoNotes(e.target.value)}
                  placeholder="Include track title, premiere date, and regional audience focus..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                disabled={promoSubmitting}
                className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {promoSubmitting ? 'Submitting Campaign...' : 'Submit Campaign for Review'}
              </button>

              {(data?.promotions || []).length > 0 && (
                <div className="border-t border-slate-800 pt-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">Your Active Requests</div>
                  {data?.promotions.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs text-slate-400"
                    >
                      <span className="truncate pr-2">{p.packageType}</span>
                      <span className="font-mono text-blue-400 capitalize shrink-0">
                        {p.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
