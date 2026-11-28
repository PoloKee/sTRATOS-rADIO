import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { NavSection } from '../types/radio';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection, subTab?: string) => void;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'channels', label: 'Channels' },
  { id: 'directory', label: 'Directory' },
  { id: 'charts', label: 'Charts & Awards' },
  { id: 'portals', label: 'Portals' },
];

export const Navbar: React.FC<NavbarProps> = ({ activeSection, onNavigate }) => {
  const { firebaseUser, authLoading, signInWithGoogle } = useAuth();
  const { data } = useRadio();
  const [mobileOpen, setMobileOpen] = useState(false);

  const unreadCount = data?.notifications.filter((n) => !n.read).length ?? 0;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#06080D]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-2xl font-bold tracking-[0.06em] text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-sm"
        >
          STRATOS RADIO
        </button>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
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
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => onNavigate('portals', 'listener')}
              className="tactile-btn hidden sm:inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 max-w-[200px]"
            >
              <span className="truncate">
                {data?.user?.displayName || firebaseUser.displayName || 'Studio Account'}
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
              onClick={() => void signInWithGoogle()}
              className="tactile-btn-primary hidden sm:inline-flex items-center justify-center rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authLoading ? 'Connecting...' : 'Sign In'}
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-200 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#0A0E17] px-5 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {NAV_ITEMS.map((item) => (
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
                onNavigate('about');
                setMobileOpen(false);
              }}
              className="flex h-11 items-center rounded-md px-3 text-left text-sm font-medium text-slate-300 hover:bg-slate-800/60"
            >
              About & Rights
            </button>
            <div className="pt-2">
              {firebaseUser ? (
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
                    void signInWithGoogle();
                    setMobileOpen(false);
                  }}
                  className="tactile-btn-primary w-full rounded-md py-2.5 text-center text-sm font-semibold text-white"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
