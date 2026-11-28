import React from 'react';
import type { NavSection } from '../types/radio';

interface FooterProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-slate-800/90 bg-[#05070B] pb-24 pt-12">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="font-display text-2xl font-bold tracking-[0.06em] text-white">
              STRATOS RADIO
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-slate-400">
              Global AI music broadcasting network. Every artist deserves an opportunity to be heard. Every producer deserves a platform. Every genre deserves a home.
            </p>
          </div>

          <div className="md:col-span-2 space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Network</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('channels')} className="text-left hover:text-white">
                46 Radio Channels
              </button>
              <button type="button" onClick={() => onNavigate('directory', 'artists')} className="text-left hover:text-white">
                Artist Directory
              </button>
              <button type="button" onClick={() => onNavigate('directory', 'producers')} className="text-left hover:text-white">
                Producer Directory
              </button>
              <button type="button" onClick={() => onNavigate('directory', 'discover')} className="text-left hover:text-white">
                AI Discovery Engine
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Culture</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('charts', 'charts')} className="text-left hover:text-white">
                Global AI Charts
              </button>
              <button type="button" onClick={() => onNavigate('charts', 'awards')} className="text-left hover:text-white">
                AI Music Awards
              </button>
              <button type="button" onClick={() => onNavigate('charts', 'community')} className="text-left hover:text-white">
                Newsroom & Events
              </button>
              <button type="button" onClick={() => onNavigate('directory', 'videos')} className="text-left hover:text-white">
                Music Video Network
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Creators & Governance</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('portals', 'artist')} className="text-left hover:text-white">
                Artist Submission Portal
              </button>
              <button type="button" onClick={() => onNavigate('portals', 'producer')} className="text-left hover:text-white">
                Producer Studio Portal
              </button>
              <button type="button" onClick={() => onNavigate('charts', 'marketplace')} className="text-left hover:text-white">
                Promotion Marketplace
              </button>
              <button type="button" onClick={() => onNavigate('about')} className="text-left hover:text-white">
                About, Rights & Takedowns
              </button>
            </div>
          </div>
        </div>

        <div className="metallic-divider my-8" />

        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
          <span>© 2026 STRATOS RADIO Global Broadcasting Network. All rights reserved.</span>
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="hover:text-slate-300"
          >
            Broadcast Charter · Rights & Content Protection
          </button>
        </div>
      </div>
    </footer>
  );
};
