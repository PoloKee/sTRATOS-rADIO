import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Menu, Radio, Search, Shield, Tv, X } from 'lucide-react';
import type { Artist, NavSection } from '../types/radio';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection, subTab?: string) => void;
  onSelectArtist: (artistId: number) => void;
  onSelectArtistGenre?: (genre: string) => void;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'channels', label: 'Channels' },
  { id: 'watch', label: 'Watch Live' },
  { id: 'charts', label: 'Charts' },
  { id: 'portals', label: 'Portals' },
  { id: 'helphub', label: 'HelpHub' },
  { id: 'about', label: 'Legal' },
];

export function groupArtistsByGenre(artists: Artist[]): { genre: string; artists: Artist[] }[] {
  const map = new Map<string, Artist[]>();
  for (const artist of artists) {
    const tokens = (artist.genres || 'Other')
      .split(/[,/|]+/)
      .map((g) => g.trim())
      .filter(Boolean);
    const genresList = tokens.length > 0 ? tokens : ['Other'];
    for (const g of genresList) {
      const existing = map.get(g) || [];
      if (!existing.some((a) => a.id === artist.id)) {
        existing.push(artist);
        map.set(g, existing);
      }
    }
  }
  return Array.from(map.entries())
    .map(([genre, list]) => ({
      genre,
      artists: list.sort((a, b) => b.monthlyListeners - a.monthlyListeners),
    }))
    .sort((a, b) => a.genre.localeCompare(b.genre));
}

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  onNavigate,
  onSelectArtist,
  onSelectArtistGenre,
}) => {
  const { authUser, authLoading, openAuthModal } = useAuth();
  const { data } = useRadio();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [artistsMenuOpen, setArtistsMenuOpen] = useState(false);
  const [mobileArtistsOpen, setMobileArtistsOpen] = useState(false);
  const [artistMenuSearch, setArtistMenuSearch] = useState('');
  const [activeGenreTab, setActiveGenreTab] = useState<string>('All');
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const siteConfig = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;
  const unreadCount = data?.notifications.filter((n) => !n.read).length ?? 0;
  const allArtists = useMemo(() => data?.artists || [], [data?.artists]);
  const isAdmin =
    data?.user?.role === 'super_admin' ||
    data?.user?.role === 'admin' ||
    data?.user?.role === 'moderator';

  const genreSections = useMemo(() => {
    const grouped = groupArtistsByGenre(allArtists);
    const q = artistMenuSearch.trim().toLowerCase();
    return grouped
      .filter((sec) => activeGenreTab === 'All' || sec.genre === activeGenreTab)
      .map((sec) => ({
        genre: sec.genre,
        artists: q
          ? sec.artists.filter((a) =>
              `${a.name} ${a.genres} ${a.region}`.toLowerCase().includes(q),
            )
          : sec.artists,
      }))
      .filter((sec) => sec.artists.length > 0);
  }, [allArtists, artistMenuSearch, activeGenreTab]);

  const allGenreNames = useMemo(
    () => groupArtistsByGenre(allArtists).map((g) => g.genre),
    [allArtists],
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setArtistsMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArtistsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#06080D]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-6 px-5 sm:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          title={siteConfig.brandName}
          onClick={() => onNavigate('home')}
          className="font-display text-xl sm:text-2xl font-bold tracking-[0.05em] text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-sm"
        >
          {siteConfig.brandShortTitle}
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links + Artists-by-Genre Dropdown */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium"
        >
          {NAV_ITEMS.slice(0, 3).map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xs ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-blue-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}

          {/* Artists Dropdown Sectioned by Genre */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              aria-expanded={artistsMenuOpen}
              aria-haspopup="true"
              onClick={() => setArtistsMenuOpen((prev) => !prev)}
              className={`relative inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xs ${
                activeSection === 'directory' || artistsMenuOpen
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span>Artists</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  artistsMenuOpen ? 'rotate-180 text-blue-400' : ''
                }`}
              />
              {activeSection === 'directory' && (
                <span
                  className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-blue-500"
                  aria-hidden="true"
                />
              )}
            </button>

            {artistsMenuOpen && (
              <div className="console-panel-double absolute left-1/2 top-[46px] z-50 w-[560px] -translate-x-1/2 rounded-lg p-4 shadow-2xl">
                <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <div className="font-display text-xl font-bold text-white">
                      Registered Artists by Genre
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {allArtists.length} artists across {allGenreNames.length} genres · Scroll to explore
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setArtistsMenuOpen(false);
                        onNavigate('directory', 'artists');
                      }}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                    >
                      Full Directory
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setArtistsMenuOpen(false);
                        onNavigate('directory', 'producers');
                      }}
                      className="text-xs text-slate-400 hover:text-white whitespace-nowrap"
                    >
                      Producers
                    </button>
                  </div>
                </div>

                {/* Search + Genre Filter Bar */}
                <div className="mt-3 space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={artistMenuSearch}
                      onChange={(e) => setArtistMenuSearch(e.target.value)}
                      placeholder="Filter artists or genres..."
                      className="console-well w-full rounded-md py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setActiveGenreTab('All')}
                      className={`rounded-sm px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        activeGenreTab === 'All'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      All Genres
                    </button>
                    {allGenreNames.map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => setActiveGenreTab(genre)}
                        className={`rounded-sm px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          activeGenreTab === genre
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {genre}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scrollable Genre-Sectioned Artist List */}
                <div className="mt-3 max-h-[340px] space-y-4 overflow-y-auto pr-1">
                  {genreSections.map((sec) => (
                    <div key={sec.genre} className="space-y-1.5">
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-1">
                        <button
                          type="button"
                          onClick={() => {
                            setArtistsMenuOpen(false);
                            if (onSelectArtistGenre) {
                              onSelectArtistGenre(sec.genre);
                            } else {
                              onNavigate('directory', 'artists');
                            }
                          }}
                          className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                        >
                          {sec.genre}
                        </button>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {sec.artists.length} {sec.artists.length === 1 ? 'artist' : 'artists'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {sec.artists.map((artist) => (
                          <button
                            key={`${sec.genre}-${artist.id}`}
                            type="button"
                            onClick={() => {
                              setArtistsMenuOpen(false);
                              onSelectArtist(artist.id);
                            }}
                            className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-slate-800/70"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-100">
                                {artist.name}
                              </div>
                              <div className="truncate text-[10px] text-slate-400">
                                {artist.region}
                              </div>
                            </div>
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                              {artist.monthlyListeners >= 1000
                                ? `${(artist.monthlyListeners / 1000).toFixed(0)}K`
                                : artist.monthlyListeners}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {genreSections.length === 0 && (
                    <div className="py-8 text-center text-xs text-slate-500">
                      No registered artists match that filter.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {NAV_ITEMS.slice(3).map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xs ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-blue-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}

          {/* Dedicated Broadcast Studio Nav Link */}
          <button
            type="button"
            title="Broadcast Studio"
            onClick={() => onNavigate('studio')}
            className={`relative inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 rounded-xs ${
              activeSection === 'studio'
                ? 'text-red-400'
                : 'text-rose-300/90 hover:text-rose-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Studio</span>
            {activeSection === 'studio' && (
              <span
                className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-red-500"
                aria-hidden="true"
              />
            )}
          </button>

          {/* Dedicated Admin Page Nav Link */}
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`relative inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-xs ${
              activeSection === 'admin'
                ? 'text-amber-300'
                : isAdmin
                  ? 'text-amber-400/90 hover:text-amber-300'
                  : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Admin</span>
            {activeSection === 'admin' && (
              <span
                className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-amber-400"
                aria-hidden="true"
              />
            )}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {authUser ? (
            <button
              type="button"
              onClick={() => onNavigate(isAdmin ? 'admin' : 'portals', isAdmin ? undefined : 'listener')}
              className="tactile-btn hidden sm:inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 max-w-[200px]"
            >
              <span className="truncate">
                {data?.user?.displayName || authUser.displayName || 'Studio Account'}
              </span>
              {unreadCount > 0 && (
                <span className="font-mono text-[11px] text-blue-400 tabular-nums">
                  ({unreadCount})
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => openAuthModal()}
              className="tactile-btn-primary hidden sm:inline-flex items-center justify-center rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authLoading ? 'Connecting...' : 'Sign In'}
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-200 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#0A0E17] px-5 py-4 lg:hidden max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col gap-2">
            {NAV_ITEMS.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`flex h-11 items-center justify-between rounded-md px-3 text-left text-sm font-medium ${
                  activeSection === item.id
                    ? 'bg-blue-600/15 text-white border border-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}

            {/* Mobile Artists by Genre Accordion */}
            <div className="rounded-md border border-slate-800 bg-[#06080D]">
              <button
                type="button"
                onClick={() => setMobileArtistsOpen((prev) => !prev)}
                className="flex h-11 w-full items-center justify-between px-3 text-left text-sm font-medium text-slate-200"
              >
                <span>Artists by Genre ({allArtists.length})</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${mobileArtistsOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {mobileArtistsOpen && (
                <div className="max-h-64 space-y-3 overflow-y-auto border-t border-slate-800 px-3 py-3">
                  {groupArtistsByGenre(allArtists).map((sec) => (
                    <div key={sec.genre}>
                      <div className="text-[11px] font-semibold text-amber-400 mb-1">
                        {sec.genre}
                      </div>
                      <div className="flex flex-col gap-1">
                        {sec.artists.map((artist) => (
                          <button
                            key={`mob-${sec.genre}-${artist.id}`}
                            type="button"
                            onClick={() => {
                              onSelectArtist(artist.id);
                              setMobileOpen(false);
                              setMobileArtistsOpen(false);
                            }}
                            className="rounded px-2 py-1.5 text-left text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
                          >
                            {artist.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {NAV_ITEMS.slice(3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`flex h-11 items-center justify-between rounded-md px-3 text-left text-sm font-medium ${
                  activeSection === item.id
                    ? 'bg-blue-600/15 text-white border border-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                onNavigate('studio');
                setMobileOpen(false);
              }}
              className={`flex h-11 items-center gap-2 rounded-md px-3 text-left text-sm font-medium ${
                activeSection === 'studio'
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                  : 'text-rose-300 hover:bg-slate-800/60'
              }`}
            >
              <Tv className="h-4 w-4" />
              <span>Broadcast Studio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onNavigate('admin');
                setMobileOpen(false);
              }}
              className={`flex h-11 items-center gap-2 rounded-md px-3 text-left text-sm font-medium ${
                activeSection === 'admin'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'text-amber-300/90 hover:bg-slate-800/60'
              }`}
            >
              <Shield className="h-4 w-4" />
              <span>Admin Dashboard</span>
            </button>

            <div className="pt-2">
              {authUser ? (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('portals', 'listener');
                    setMobileOpen(false);
                  }}
                  className="tactile-btn w-full rounded-md py-2.5 text-center text-sm font-semibold text-white"
                >
                  Open Studio Account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    openAuthModal();
                    setMobileOpen(false);
                  }}
                  className="tactile-btn-primary w-full rounded-md py-2.5 text-center text-sm font-semibold text-white"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
