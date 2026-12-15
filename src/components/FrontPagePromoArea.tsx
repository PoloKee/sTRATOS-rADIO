import React from 'react';
import {
  ArrowRight,
  ExternalLink,
  Image as ImageIcon,
  Megaphone,
  Music2,
  Pause,
  Play,
  Settings2,
  Youtube,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import type { NavSection, PromotionalItem } from '../types/radio';
import { DEFAULT_SITE_CMS_CONFIG, getContrastTextMode } from '../lib/siteCmsDefaults';

interface FrontPagePromoAreaProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const FrontPagePromoArea: React.FC<FrontPagePromoAreaProps> = ({ onNavigate }) => {
  const { data, currentTrack, isPlaying, playTrack, togglePlayPause, showToast } = useRadio();
  const siteConfig = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;
  const promos = (data?.promotionalItems || []).filter((p) => p.isActive);
  const isAdmin =
    data?.user?.role === 'super_admin' ||
    data?.user?.role === 'admin' ||
    data?.user?.role === 'moderator';

  if (!siteConfig.showPromoArea) return null;

  const handlePromoAction = (promo: PromotionalItem) => {
    const dest = promo.ctaUrl?.trim();
    if (!dest) {
      onNavigate('portals', 'artist');
      return;
    }
    if (/^(home|channels|directory|charts|portals|helphub|about|admin)(:[a-z0-9_-]+)?$/i.test(dest)) {
      const [sec, sub] = dest.split(':');
      onNavigate(sec.toLowerCase() as NavSection, sub);
      return;
    }
    if (dest.startsWith('https://') || dest.startsWith('http://')) {
      window.open(dest, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePlayPromoMusic = (promo: PromotionalItem) => {
    const syntheticId = 800000 + promo.id;
    const isThisActive = currentTrack?.id === syntheticId && isPlaying;
    if (isThisActive) {
      togglePlayPause();
      return;
    }
    playTrack({
      id: syntheticId,
      title: promo.title,
      artistId: null,
      artistName: promo.subtitle || 'Polo Energy Promotional Stage',
      featuredArtists: null,
      producerId: null,
      producerName: null,
      stationId: null,
      desiredChannels: 'Front Page Promo Stage',
      genre: promo.badgeLabel || 'Featured Promo',
      subgenre: null,
      mood: 'Featured',
      language: 'English',
      releaseDate: new Date().toISOString().slice(0, 10),
      durationSec: 210,
      bpm: 122,
      musicalKey: 'Cm',
      explicit: false,
      audioUrl: promo.audioUrl || null,
      artworkUrl: promo.mediaImageUrl || null,
      description: promo.body,
      lyrics: null,
      isInstrumental: false,
      isPremiere: true,
      isEditorPick: true,
      isPromoted: true,
      submissionStatus: 'broadcasting',
      reviewNotes: null,
      rightsOwnership: true,
      rightsDistribution: true,
      rightsSampleCleared: true,
      rightsAiLicensed: true,
      aiToolsUsed: null,
      playsCount: 1,
      favoritesCount: 0,
      submittedByUid: null,
    });
    showToast(`Playing promotional feature: "${promo.title}"`);
  };

  if (promos.length === 0 && !isAdmin) return null;

  const [leadPromo, ...secondaryPromos] = promos;

  return (
    <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-400">
            {siteConfig.promoAreaEyebrow}
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {siteConfig.promoAreaHeadline}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            {siteConfig.promoAreaSubheadline}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('admin', 'promos')}
            className="tactile-btn inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Manage Promotional Area
          </button>
        )}
      </div>

      {promos.length === 0 ? (
        <div className="console-panel mt-6 rounded-lg p-8 text-center">
          <p className="text-sm text-slate-400">
            No active promotional items yet. Add pictures, music tracks, YouTube videos, or announcements from the Admin Dashboard.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('admin', 'promos')}
            className="tactile-btn-primary mt-4 rounded-md px-4 py-2 text-xs font-semibold text-white"
          >
            Add First Promo Item
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Lead Full-Width Promotional Feature */}
          {leadPromo && (() => {
            const darkText = getContrastTextMode(leadPromo.bgColor) === 'dark';
            const btnDarkText = getContrastTextMode(leadPromo.accentColor) === 'dark';
            const isMusicActive = currentTrack?.id === 800000 + leadPromo.id && isPlaying;
            return (
              <div
                className="overflow-hidden rounded-lg border shadow-2xl"
                style={{
                  backgroundColor: leadPromo.bgColor,
                  borderColor: `${leadPromo.accentColor}55`,
                }}
              >
                <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
                  {/* Visual / Video / Image Box */}
                  <div className="relative min-h-[250px] lg:col-span-5 bg-black/40">
                    {leadPromo.contentType === 'video' && leadPromo.youtubeVideoId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${leadPromo.youtubeVideoId}`}
                        title={leadPromo.title}
                        className="h-full min-h-[260px] w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : leadPromo.mediaImageUrl ? (
                      <>
                        <img
                          src={leadPromo.mediaImageUrl}
                          alt={leadPromo.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      </>
                    ) : (
                      <div className="flex h-full min-h-[240px] flex-col items-center justify-center p-6 text-center">
                        <Megaphone className="h-10 w-10" style={{ color: leadPromo.accentColor }} />
                        <span className="mt-2 font-display text-2xl font-bold text-white">
                          {leadPromo.badgeLabel || 'Polo Energy Spotlight'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Lead Promo Details */}
                  <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                    <div>
                      <div
                        className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em]"
                        style={{ color: darkText ? '#1E293B' : leadPromo.accentColor }}
                      >
                        <span>{leadPromo.badgeLabel || 'Featured Promo'}</span>
                        {leadPromo.subtitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={darkText ? 'text-slate-700' : 'text-slate-300'}>
                              {leadPromo.subtitle}
                            </span>
                          </>
                        )}
                      </div>
                      <h3
                        className={`mt-2 font-display text-3xl font-bold sm:text-4xl ${
                          darkText ? 'text-slate-950' : 'text-white'
                        }`}
                      >
                        {leadPromo.title}
                      </h3>
                      <p
                        className={`mt-3 text-sm leading-relaxed ${
                          darkText ? 'text-slate-800' : 'text-slate-300'
                        }`}
                      >
                        {leadPromo.body}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      {(leadPromo.contentType === 'music' || leadPromo.audioUrl) && (
                        <button
                          type="button"
                          onClick={() => handlePlayPromoMusic(leadPromo)}
                          className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold shadow-md transition-transform active:translate-y-px"
                          style={{
                            backgroundColor: leadPromo.accentColor,
                            color: btnDarkText ? '#090D16' : '#FFFFFF',
                          }}
                        >
                          {isMusicActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          {isMusicActive ? 'Pause Promo Track' : 'Play Promo Music'}
                        </button>
                      )}
                      {leadPromo.ctaLabel && (
                        <button
                          type="button"
                          onClick={() => handlePromoAction(leadPromo)}
                          className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold transition-transform active:translate-y-px"
                          style={
                            leadPromo.contentType === 'music' || leadPromo.audioUrl
                              ? {
                                  backgroundColor: darkText ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.08)',
                                  color: darkText ? '#0F172A' : '#F8FAFC',
                                  border: `1px solid ${leadPromo.accentColor}55`,
                                }
                              : {
                                  backgroundColor: leadPromo.accentColor,
                                  color: btnDarkText ? '#090D16' : '#FFFFFF',
                                }
                          }
                        >
                          <span>{leadPromo.ctaLabel}</span>
                          {leadPromo.ctaUrl?.startsWith('http') ? (
                            <ExternalLink className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Secondary Promo Cards Grid */}
          {secondaryPromos.length > 0 && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {secondaryPromos.map((promo) => {
                const darkText = getContrastTextMode(promo.bgColor) === 'dark';
                const btnDarkText = getContrastTextMode(promo.accentColor) === 'dark';
                const isMusicActive = currentTrack?.id === 800000 + promo.id && isPlaying;
                return (
                  <div
                    key={promo.id}
                    className="flex flex-col justify-between overflow-hidden rounded-lg border"
                    style={{
                      backgroundColor: promo.bgColor,
                      borderColor: `${promo.accentColor}44`,
                    }}
                  >
                    <div>
                      {promo.contentType === 'video' && promo.youtubeVideoId ? (
                        <div className="aspect-video w-full bg-black">
                          <iframe
                            src={`https://www.youtube.com/embed/${promo.youtubeVideoId}`}
                            title={promo.title}
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : promo.mediaImageUrl ? (
                        <div className="relative h-44 w-full overflow-hidden bg-black/30">
                          <img
                            src={promo.mediaImageUrl}
                            alt={promo.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        </div>
                      ) : null}

                      <div className="p-5">
                        <div
                          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]"
                          style={{ color: darkText ? '#1E293B' : promo.accentColor }}
                        >
                          {promo.contentType === 'music' && <Music2 className="h-3.5 w-3.5" />}
                          {promo.contentType === 'video' && <Youtube className="h-3.5 w-3.5" />}
                          {promo.contentType === 'image' && <ImageIcon className="h-3.5 w-3.5" />}
                          {promo.contentType === 'announcement' && <Megaphone className="h-3.5 w-3.5" />}
                          <span>{promo.badgeLabel || promo.contentType}</span>
                        </div>
                        <h3
                          className={`mt-1.5 font-display text-2xl font-bold ${
                            darkText ? 'text-slate-950' : 'text-white'
                          }`}
                        >
                          {promo.title}
                        </h3>
                        {promo.subtitle && (
                          <div
                            className={`mt-0.5 text-xs ${
                              darkText ? 'text-slate-700' : 'text-slate-300'
                            }`}
                          >
                            {promo.subtitle}
                          </div>
                        )}
                        <p
                          className={`mt-2.5 text-xs leading-relaxed ${
                            darkText ? 'text-slate-800' : 'text-slate-300'
                          }`}
                        >
                          {promo.body}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-5 py-3.5">
                      {(promo.contentType === 'music' || promo.audioUrl) && (
                        <button
                          type="button"
                          onClick={() => handlePlayPromoMusic(promo)}
                          className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold"
                          style={{
                            backgroundColor: promo.accentColor,
                            color: btnDarkText ? '#090D16' : '#FFFFFF',
                          }}
                        >
                          {isMusicActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {isMusicActive ? 'Playing' : 'Listen'}
                        </button>
                      )}
                      {promo.ctaLabel && (
                        <button
                          type="button"
                          onClick={() => handlePromoAction(promo)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold ${
                            darkText
                              ? 'bg-slate-900/10 text-slate-900 hover:bg-slate-900/20'
                              : 'bg-white/10 text-white hover:bg-white/15'
                          }`}
                        >
                          <span>{promo.ctaLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
