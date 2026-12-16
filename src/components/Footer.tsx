import React from 'react';
import { Mail, Shield } from 'lucide-react';
import type { NavSection } from '../types/radio';
import { useEmail } from '../context/EmailContext';
import { useRadio } from '../context/RadioContext';
import { POLO_ENERGY_EMAIL } from '../services/emailService';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface FooterProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { openDirectEmailComposer } = useEmail();
  const { data } = useRadio();
  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  return (
    <footer className="border-t border-slate-800/90 bg-[#05070B] pb-24 pt-12">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="font-display text-2xl font-bold tracking-[0.05em] text-white">
              {cms.brandName}
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-400">
              {cms.footerTagline}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => openDirectEmailComposer('Polo Energy AI Radio Inquiry')}
                className="tactile-btn inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold text-blue-300 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5" />
                Email {cms.footerContactEmail || POLO_ENERGY_EMAIL}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin', 'overview')}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-amber-300 hover:text-amber-200"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Dashboard
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Network</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('channels')} className="text-left hover:text-white">
                {data?.stations.length || 46} Radio Channels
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
            <div className="font-semibold text-slate-200">HelpHub &amp; Setup</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('helphub', 'pictures')} className="text-left hover:text-white">
                Picture &amp; Visual Guide
              </button>
              <button type="button" onClick={() => onNavigate('helphub', 'server')} className="text-left hover:text-white">
                SQL Server Setup
              </button>
              <button type="button" onClick={() => onNavigate('helphub', 'audio')} className="text-left hover:text-white">
                Real Audio Streaming
              </button>
              <button type="button" onClick={() => onNavigate('helphub', 'ollama')} className="text-left hover:text-white">
                Ollama Broadcast Setup
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Creators &amp; Governance</div>
            <div className="flex flex-col gap-1.5 text-slate-400">
              <button type="button" onClick={() => onNavigate('portals', 'artist')} className="text-left hover:text-white">
                Artist Application &amp; Music Submission
              </button>
              <button type="button" onClick={() => onNavigate('portals', 'producer')} className="text-left hover:text-white">
                Producer Studio Portal
              </button>
              <button type="button" onClick={() => onNavigate('charts', 'marketplace')} className="text-left hover:text-white">
                Promotion Marketplace
              </button>
              <button type="button" onClick={() => onNavigate('about')} className="text-left hover:text-white">
                Legal Contracts &amp; Rights Center
              </button>
            </div>
          </div>
        </div>

        <div className="metallic-divider my-8" />

        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>{cms.footerCopyrightText}</span>
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="text-slate-400 hover:text-white"
          >
            Broadcast Charter · Rights &amp; Content Protection
          </button>
        </div>
      </div>
    </footer>
  );
};
