export interface SiteCmsConfig {
  // Brand & Navigation
  brandName: string;
  brandShortTitle: string;
  primaryAccentColor: string;
  canvasBgColor: string;

  // Front Page Hero
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroPrimaryCtaLabel: string;
  heroSecondaryCtaLabel: string;
  heroExploreCtaLabel: string;
  heroImageUrl: string;
  heroStat1Value: string;
  heroStat1Label: string;
  heroStat2Label: string;
  heroStat3Label: string;
  heroStat4Value: string;
  heroStat4Label: string;

  // Front Page Sections & Spotlights
  showPromoArea: boolean;
  promoAreaEyebrow: string;
  promoAreaHeadline: string;
  promoAreaSubheadline: string;

  showDualSpotlight: boolean;
  newlyEmergedEyebrow: string;
  newlyEmergedTitle: string;
  artistOfMonthEyebrow: string;
  artistOfMonthImageUrl: string;

  showFrontPageUploader: boolean;
  showFlagshipChannels: boolean;
  flagshipSectionTitle: string;
  flagshipSectionSubtitle: string;
  flagshipHighlightStationSlug: string;

  showRotationTable: boolean;
  rotationSectionTitle: string;
  rotationSectionSubtitle: string;

  showPoloEnergyFeature: boolean;
  poloEnergyEyebrow: string;
  poloEnergyFallbackImageUrl: string;

  showProducersEvents: boolean;
  producersSectionTitle: string;
  eventsSectionTitle: string;
  eventsHeaderImageUrl: string;

  showCtaBanner: boolean;
  ctaBannerEyebrow: string;
  ctaBannerHeadline: string;
  ctaBannerBody: string;
  ctaBannerPrimaryLabel: string;
  ctaBannerSecondaryLabel: string;

  // Other Pages Editable Headers & Copy
  channelsPageEyebrow: string;
  channelsPageTitle: string;
  channelsPageSubtitle: string;

  directoryPageEyebrow: string;
  directoryPageTitle: string;

  chartsPageEyebrow: string;
  chartsPageTitle: string;

  portalsPageEyebrow: string;
  portalsPageTitle: string;

  helphubPageTitle: string;
  helphubPageSubtitle: string;

  aboutPageTitle: string;
  aboutPageSubtitle: string;

  // Footer & Copyright
  footerTagline: string;
  footerContactEmail: string;
  footerCopyrightText: string;
}

export const DEFAULT_SITE_CMS_CONFIG: SiteCmsConfig = {
  brandName: 'Polo Energy AI Radio Platform',
  brandShortTitle: 'POLO ENERGY AI RADIO',
  primaryAccentColor: '#3B82F6',
  canvasBgColor: '#06080D',

  heroEyebrow: 'Polo Energy AI Radio Platform · 46 Live Genre & Specialty Channels',
  heroHeadline: 'Where AI Artists and Producers Broadcast to the World',
  heroSubheadline:
    'Every independent creator deserves transparent radio rotation. Stream 46 dedicated genre stations in real time, discover verified AI artists and studio beatmakers, and submit cleared masters directly to global programming desks.',
  heroPrimaryCtaLabel: 'Tune Live Broadcast',
  heroSecondaryCtaLabel: 'Apply as Artist & Submit Music',
  heroExploreCtaLabel: 'Explore All 46 Channels',
  heroImageUrl: '/src/assets/images/hero_broadcast_studio_1795842091073.jpg',
  heroStat1Value: '46',
  heroStat1Label: 'Active Global Genre & Specialty Stations',
  heroStat2Label: 'Concurrent Global Radio Listeners',
  heroStat3Label: 'Rights-Cleared Masters in Live Rotation',
  heroStat4Value: '60 / 40',
  heroStat4Label: 'Audited Established-to-Emerging Ratio',

  showPromoArea: true,
  promoAreaEyebrow: 'Network Showcase · Sponsored & Featured Drops',
  promoAreaHeadline: 'Polo Energy Promotional Stage',
  promoAreaSubheadline:
    'Featured artist releases, studio campaigns, live visuals, music streams, and announcements curated directly from the Polo Energy Admin Desk.',

  showDualSpotlight: true,
  newlyEmergedEyebrow: 'Freshly Discovered · Emerging Rotation',
  newlyEmergedTitle: 'Newly Emerged AI Artists',
  artistOfMonthEyebrow: 'AI Artist of the Month',
  artistOfMonthImageUrl: '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',

  showFrontPageUploader: true,
  showFlagshipChannels: true,
  flagshipSectionTitle: 'Flagship Broadcast Channels',
  flagshipSectionSubtitle:
    'Continuous genre-specific programming with real-time Web Audio streaming and open creator submissions.',
  flagshipHighlightStationSlug: 'ai-top-40',

  showRotationTable: true,
  rotationSectionTitle: 'Global Broadcast Rotation',
  rotationSectionSubtitle:
    'Verified releases currently spinning across Polo Energy AI Radio Platform channels.',

  showPoloEnergyFeature: true,
  poloEnergyEyebrow: 'Polo Energy · Dedicated 7-Day Global Rotation',
  poloEnergyFallbackImageUrl: '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',

  showProducersEvents: true,
  producersSectionTitle: 'Featured Producers',
  eventsSectionTitle: 'Live Events & Takeovers',
  eventsHeaderImageUrl: '/src/assets/images/producer_modular_console_1795842094778.jpg',

  showCtaBanner: true,
  ctaBannerEyebrow: 'Open Global Creator Network · Zero Label Gatekeepers',
  ctaBannerHeadline: 'Ready to Put Your Music into Global Rotation?',
  ctaBannerBody:
    'Register your artist or producer profile, declare transparent ownership and AI tool licensing, and submit your masters directly to any of our 46 broadcast stations.',
  ctaBannerPrimaryLabel: 'Open Artist Portal',
  ctaBannerSecondaryLabel: 'AI Music Discovery',

  channelsPageEyebrow: 'Global Broadcast Network · Live Stations',
  channelsPageTitle: 'Radio Channel Directory',
  channelsPageSubtitle:
    'Filter stations by genre, mood, energy level, era, instrumentation, and region. Every channel runs live continuous Web Audio streaming with transparent artist rotation policies.',

  directoryPageEyebrow: 'Global Creator Directory & Discovery Engine',
  directoryPageTitle: 'Verified AI Artist Directory',

  chartsPageEyebrow: 'Charts, Awards & Creator Community',
  chartsPageTitle: 'Global Charts & AI Music Awards',

  portalsPageEyebrow: 'Creator & Listener Portals',
  portalsPageTitle: 'Studio Portals & Submissions',

  helphubPageTitle: 'Polo Energy HelpHub & Operations Manual',
  helphubPageSubtitle:
    'Complete visual reference for every studio image and feature, SQL server setup, real audio broadcasting, and Ollama network guides.',

  aboutPageTitle: 'Legal Contracts & Rights Center',
  aboutPageSubtitle:
    'Binding agreements, transparent rotation charters, DMCA protection, and ownership governance by Polo Energy Publishing Group.',

  footerTagline:
    'Global AI music broadcasting network. Every artist deserves an opportunity to be heard. Every producer deserves a platform. Every genre deserves a home.',
  footerContactEmail: 'POLO1ENERGY@GMAIL.COM',
  footerCopyrightText:
    '© 2026 Polo Energy Publishing Group. All Rights Reserved. Polo Energy Publishing Group is the sole owner and operator of this site and the Polo Energy AI Radio Platform.',
};

export function mergeSiteCmsConfig(raw?: string | Partial<SiteCmsConfig> | null): SiteCmsConfig {
  if (!raw) return { ...DEFAULT_SITE_CMS_CONFIG };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_SITE_CMS_CONFIG, ...(parsed as Partial<SiteCmsConfig>) };
    }
  } catch {
    // Fallback to defaults if malformed
  }
  return { ...DEFAULT_SITE_CMS_CONFIG };
}

/**
 * Computes WCAG-friendly light or dark foreground text based on a hex background color.
 */
export function getContrastTextMode(hex: string | null | undefined): 'dark' | 'light' {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex.trim())) return 'light';
  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance heuristic
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 155 ? 'dark' : 'light';
}
