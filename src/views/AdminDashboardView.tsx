import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Database,
  Globe,
  LayoutDashboard,
  LogIn,
  Megaphone,
  Music2,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sliders,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';
import {
  reviewArtistApplication,
  subscribeToAllArtistApplications,
  type ArtistApplicationRecord,
} from '../services/artistPortalService';
import type {
  Artist,
  AuditLogItem,
  AwardNominee,
  CommunityPost,
  FrontpageUpload,
  NavSection,
  Producer,
  PromotionalItem,
  Station,
  StationFieldDefinition,
  StationTemplate,
  Track,
  UserProfile,
} from '../types/radio';
import { DEFAULT_SITE_CMS_CONFIG, type SiteCmsConfig } from '../lib/siteCmsDefaults';
import { StationTemplateRegistryPanel } from '../components/admin/StationTemplateRegistryPanel';
import { AdminArtistsPanel } from '../components/admin/AdminArtistsPanel';
import { AdminSiteCmsPanel } from '../components/admin/AdminSiteCmsPanel';
import { AdminPromosPanel } from '../components/admin/AdminPromosPanel';
import { AdminControlCenter } from '../components/AdminControlCenter';

interface AdminOverviewPayload {
  metrics: {
    totalUsers: number;
    totalArtists: number;
    totalProducers: number;
    totalSubmissions: number;
    activeChannels: number;
    tracksInRotation: number;
    liveListeners: number;
    totalPlays: number;
    pendingApprovals: number;
    signedContracts?: number;
    openDisputes?: number;
    activePromos?: number;
  };
  users: UserProfile[];
  tracks: Track[];
  stations: Station[];
  artists: Artist[];
  producers: Producer[];
  communityPosts: CommunityPost[];
  awardsNominees: AwardNominee[];
  frontpageUploads: FrontpageUpload[];
  auditLogs: AuditLogItem[];
  siteConfig: SiteCmsConfig;
  promotionalItems: PromotionalItem[];
  stationFieldRegistry: StationFieldDefinition[];
  stationTemplates: StationTemplate[];
}

type AdminTab =
  | 'overview'
  | 'stations'
  | 'cms'
  | 'promos'
  | 'artists'
  | 'content'
  | 'operations';

interface AdminDashboardViewProps {
  initialTab?: string;
  onNavigate: (section: NavSection, subTab?: string) => void;
}

function parseInitialTab(raw?: string): { tab: AdminTab; stationId: number | null } {
  if (!raw) return { tab: 'overview', stationId: null };
  if (raw.startsWith('station-template:')) {
    const id = Number(raw.split(':')[1]);
    return { tab: 'stations', stationId: Number.isInteger(id) && id > 0 ? id : null };
  }
  const allowed: AdminTab[] = [
    'overview',
    'stations',
    'cms',
    'promos',
    'artists',
    'content',
    'operations',
  ];
  if (allowed.includes(raw as AdminTab)) {
    return { tab: raw as AdminTab, stationId: null };
  }
  return { tab: 'overview', stationId: null };
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  initialTab,
  onNavigate,
}) => {
  const { firebaseUser, authReady, signInWithGoogle } = useAuth();
  const { data: radioData, apiFetch, refreshData, showToast, tuneStation } = useRadio();

  const parsedInit = useMemo(() => parseInitialTab(initialTab), [initialTab]);
  const [activeTab, setActiveTab] = useState<AdminTab>(parsedInit.tab);
  const [targetStationId, setTargetStationId] = useState<number | null>(parsedInit.stationId);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [artistApps, setArtistApps] = useState<ArtistApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contentSubTab, setContentSubTab] = useState<'uploads' | 'producers' | 'events' | 'awards'>(
    'uploads',
  );

  useEffect(() => {
    setActiveTab(parsedInit.tab);
    if (parsedInit.stationId) setTargetStationId(parsedInit.stationId);
  }, [parsedInit]);

  const loadAdminOverview = useCallback(async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminOverviewPayload>('/api/admin/overview');
      setOverview(res);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Administrator access required to view the Site Management Dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, firebaseUser]);

  useEffect(() => {
    if (authReady) {
      void loadAdminOverview();
    }
  }, [authReady, loadAdminOverview]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const unsub = subscribeToAllArtistApplications((rows) => {
      setArtistApps(rows);
    });
    return () => unsub();
  }, [authReady, firebaseUser]);

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([loadAdminOverview(), refreshData()]);
  }, [loadAdminOverview, refreshData]);

  const handleReviewApplication = async (
    id: string,
    status: 'approved' | 'rejected',
    notes: string,
  ) => {
    try {
      await reviewArtistApplication(id, status, notes);
      showToast(`Artist application marked ${status}.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to review application.');
    }
  };

  // Content Desk actions (Uploads, Producers, Events, Awards)
  const handleToggleUploadFeatured = async (u: FrontpageUpload) => {
    try {
      await apiFetch(`/api/admin/frontpage-uploads/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ featuredOnFrontPage: !u.featuredOnFrontPage }),
      });
      showToast(`Updated Front Page visibility for "${u.title}".`);
      await handleRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update upload.');
    }
  };

  const handleDeleteUpload = async (u: FrontpageUpload) => {
    try {
      await apiFetch(`/api/admin/frontpage-uploads/${u.id}`, { method: 'DELETE' });
      showToast(`Removed Front Page upload "${u.title}".`);
      await handleRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to remove upload.');
    }
  };

  const handleToggleProducer = async (
    p: Producer,
    field: 'verified' | 'featured' | 'openForCollab',
  ) => {
    try {
      await apiFetch(`/api/admin/producers/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !p[field] }),
      });
      showToast(`Updated producer ${p.name}.`);
      await handleRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update producer.');
    }
  };

  const handleDeleteCommunityPost = async (post: CommunityPost) => {
    try {
      await apiFetch(`/api/admin/community/${post.id}`, { method: 'DELETE' });
      showToast(`Deleted "${post.title}".`);
      await handleRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const handleToggleAwardFinalist = async (nom: AwardNominee) => {
    try {
      await apiFetch(`/api/admin/awards/${nom.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ finalist: !nom.finalist }),
      });
      showToast(`Updated award nominee ${nom.nomineeName}.`);
      await handleRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update nominee.');
    }
  };

  // Sign-In Gate
  if (authReady && !firebaseUser) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <div className="console-panel-double rounded-lg p-8 text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-amber-400/15 border border-amber-400/40 text-amber-300">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl font-bold text-white">
            Polo Energy Full-Site Admin Dashboard
          </h1>
          <p className="text-sm text-slate-400">
            Sign in with your administrator Google account to edit every page, manage stations via the Field Registry &amp; Template Editor, control Front Page promotions, and manage all registered artists.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-6 py-3 text-xs font-semibold text-white"
          >
            <LogIn className="h-4 w-4" />
            Sign In as Administrator
          </button>
        </div>
      </div>
    );
  }

  if (loading && !overview) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 space-y-5">
        <div className="h-10 w-80 animate-pulse rounded-md bg-slate-800/70" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-lg bg-slate-900/80" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <div className="console-panel-double rounded-lg p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-rose-400 text-sm font-semibold">
            <ShieldAlert className="h-5 w-5" />
            Administrator Access Restricted
          </div>
          <p className="text-sm text-slate-300">
            {error || 'Your signed-in account does not currently have administrator privileges.'}
          </p>
          <div className="console-well rounded-md p-3.5 text-xs text-slate-400">
            Signed in as:{' '}
            <span className="font-mono text-slate-200">{firebaseUser?.email}</span> (Role:{' '}
            <span className="font-mono capitalize text-amber-300">
              {radioData?.user?.role || 'listener'}
            </span>)
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void loadAdminOverview()}
              className="tactile-btn rounded-md px-4 py-2 text-xs font-semibold text-white"
            >
              Retry Access Check
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="tactile-btn-primary rounded-md px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  const yellowStation =
    overview.stations.find(
      (s) => s.slug === (overview.siteConfig?.flagshipHighlightStationSlug || 'ai-top-40'),
    ) || overview.stations[0];

  const navLinks: {
    id: AdminTab;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Dashboard Overview', hint: 'KPIs & quick actions', icon: LayoutDashboard },
    {
      id: 'stations',
      label: 'Stations & Field Registry',
      hint: 'Arrows, yellow AI Top 40 & templates',
      icon: Radio,
      count: overview.stations.length,
    },
    { id: 'cms', label: 'Front Page & Site CMS', hint: 'Text, photos, colors & toggles', icon: Sliders },
    {
      id: 'promos',
      label: 'Front Page Promos',
      hint: 'Pictures, music & YouTube',
      icon: Megaphone,
      count: overview.promotionalItems.length,
    },
    {
      id: 'artists',
      label: 'Registered Artists',
      hint: 'All artists & applications',
      icon: Users,
      count: overview.artists.length,
    },
    {
      id: 'content',
      label: 'Uploads, Producers & Events',
      hint: 'Front-page tracks & awards',
      icon: Music2,
    },
    {
      id: 'operations',
      label: 'Broadcast Ops, Legal & Users',
      hint: 'AI schedule, DMCA & RBAC',
      icon: Wrench,
    },
  ];

  const m = overview.metrics;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 pb-28 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 256px-equivalent Admin Navigation Rail */}
        <aside className="lg:col-span-3 xl:col-span-3">
          <div className="console-panel sticky top-20 rounded-lg p-4 space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Shield className="h-4 w-4" />
                {radioData?.user?.role === 'super_admin'
                  ? 'Top Admin · Super Admin'
                  : 'Admin Control Suite'}
              </div>
              <div className="mt-1 font-display text-xl font-bold text-white">
                Site-Wide CMS
              </div>
              <div className="truncate font-mono text-[11px] text-slate-400">
                {firebaseUser?.email}
              </div>
              {radioData?.user?.role === 'super_admin' && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-sm border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] text-amber-200">
                  <span>Super Admin · Verified Artist</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('portals', 'artist')}
                    className="font-semibold underline hover:text-white"
                  >
                    Artist Portal
                  </button>
                </div>
              )}
            </div>

            <nav className="space-y-1" aria-label="Admin sections">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{item.label}</div>
                        <div
                          className={`truncate text-[10px] ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {item.hint}
                        </div>
                      </div>
                    </div>
                    {item.count !== undefined && (
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          active ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-slate-800 pt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="tactile-btn inline-flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
              >
                <Globe className="h-3.5 w-3.5 text-blue-400" />
                View Live Front Page
              </button>
              <button
                type="button"
                onClick={() => void handleRefreshAll()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-800 bg-[#080B12] px-3 py-2 text-xs font-medium text-slate-400 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Database
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <section className="lg:col-span-9 space-y-6 min-w-0">
          {/* Top Breadcrumb & Context Header */}
          <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg px-5 py-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-blue-400">
                Polo Energy Admin / {navLinks.find((n) => n.id === activeTab)?.label}
              </div>
              <h1 className="mt-0.5 font-display text-3xl font-bold text-white">
                {navLinks.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>
            {yellowStation && activeTab !== 'stations' && (
              <button
                type="button"
                onClick={() => {
                  setTargetStationId(yellowStation.id);
                  setActiveTab('stations');
                }}
                className="inline-flex items-center gap-2 rounded-md border border-amber-400/60 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
              >
                <Radio className="h-3.5 w-3.5 text-amber-300" />
                Edit Yellow {yellowStation.name}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Live Broadcast Stations', value: m.activeChannels },
                  { label: 'Concurrent Live Listeners', value: m.liveListeners.toLocaleString() },
                  { label: 'Registered Artists', value: m.totalArtists },
                  { label: 'Active Front-Page Promos', value: m.activePromos ?? overview.promotionalItems.filter((p) => p.isActive).length },
                  { label: 'Station Registry Fields', value: overview.stationFieldRegistry.length },
                  { label: 'Tracks in Rotation', value: m.tracksInRotation },
                  { label: 'Pending Approvals', value: m.pendingApprovals },
                  { label: 'Signed Legal Contracts', value: m.signedContracts ?? 0 },
                ].map((stat) => (
                  <div key={stat.label} className="console-panel rounded-lg p-4">
                    <div className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {stat.value}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Direct Quick Launch Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="console-panel-double rounded-lg p-5 space-y-3 border-amber-400/40">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <Database className="h-4 w-4" />
                    Station Template Editor &amp; Field Registry
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Arrow-Navigate Every Station &amp; Genre
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Cycle across all {overview.stations.length} stations with Left/Right arrows using one unified field template. Update the yellow{' '}
                    <strong className="text-amber-300">{yellowStation?.name || 'AI Top 40'}</strong>{' '}
                    live listener count, background color, Listen button, description, and Global options, or lock a station’s fields to prevent accidental edits.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (yellowStation) setTargetStationId(yellowStation.id);
                      setActiveTab('stations');
                    }}
                    className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open Station Template Editor
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="console-panel rounded-lg p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
                    <Megaphone className="h-4 w-4" />
                    Front Page Promotional Area
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Load Pictures, Music &amp; YouTube Campaigns
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Publish sponsored hero drops, playable MP3/WAV promos, YouTube video spotlights, and announcements directly onto the Polo Energy Front Page.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('promos')}
                    className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                  >
                    Manage Front Page Promos
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="console-panel rounded-lg p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <Sliders className="h-4 w-4" />
                    Full-Site Content &amp; Picture Manager
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Change Every Headline, Picture &amp; Section
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Edit Front Page hero copy, swap site-wide photos, toggle visibility of any section, customize theme colors, and update headers for Channels, Directory, Charts, Portals, HelpHub, and Legal pages.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cms')}
                    className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open Site CMS Editor
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="console-panel rounded-lg p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-violet-400">
                    <Users className="h-4 w-4" />
                    Registered Artists Roster ({overview.artists.length})
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Manage All Artists &amp; Genre Sections
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Every artist registered here automatically appears in the Homepage top menu Artists dropdown sectioned by genre. Edit bios, portraits, verified flags, and spotlight placements.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('artists')}
                    className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open Registered Artists
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Recent Audit Log */}
              <div className="console-panel rounded-lg p-5 space-y-3">
                <h3 className="font-display text-2xl font-bold text-white">
                  Recent Administrative Activity
                </h3>
                <div className="divide-y divide-slate-800/70">
                  {overview.auditLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono text-blue-400">{log.action}</span>
                        <span className="mx-2 text-slate-600">·</span>
                        <span className="text-slate-300">{log.details}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {log.actorEmail}
                      </span>
                    </div>
                  ))}
                  {overview.auditLogs.length === 0 && (
                    <p className="py-3 text-xs text-slate-500">
                      Administrative changes are automatically logged here.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: STATIONS TEMPLATE & FIELD REGISTRY */}
          {activeTab === 'stations' && (
            <StationTemplateRegistryPanel
              stations={overview.stations}
              fieldRegistry={overview.stationFieldRegistry}
              templates={overview.stationTemplates}
              initialStationId={targetStationId ?? yellowStation?.id ?? null}
              apiFetch={apiFetch}
              onRefreshAll={handleRefreshAll}
              showToast={showToast}
              onTuneStation={(st) => tuneStation(st, true)}
            />
          )}

          {/* TAB: FULL SITE CMS */}
          {activeTab === 'cms' && (
            <AdminSiteCmsPanel
              siteConfig={overview.siteConfig || DEFAULT_SITE_CMS_CONFIG}
              stations={overview.stations}
              apiFetch={apiFetch}
              onRefreshAll={handleRefreshAll}
              showToast={showToast}
            />
          )}

          {/* TAB: FRONT PAGE PROMOTIONAL AREA */}
          {activeTab === 'promos' && (
            <AdminPromosPanel
              promotionalItems={overview.promotionalItems}
              apiFetch={apiFetch}
              onRefreshAll={handleRefreshAll}
              showToast={showToast}
            />
          )}

          {/* TAB: REGISTERED ARTISTS */}
          {activeTab === 'artists' && (
            <AdminArtistsPanel
              artists={overview.artists}
              artistApplications={artistApps}
              apiFetch={apiFetch}
              onRefreshAll={handleRefreshAll}
              onReviewApplication={handleReviewApplication}
              showToast={showToast}
            />
          )}

          {/* TAB: CONTENT DESK (Front-Page Uploads, Producers, Events, Awards) */}
          {activeTab === 'content' && (
            <div className="space-y-5">
              <div className="console-panel flex flex-wrap items-center gap-1.5 rounded-lg p-3">
                {(
                  [
                    { id: 'uploads', label: `Front Page Music Uploads (${overview.frontpageUploads.length})` },
                    { id: 'producers', label: `Producers (${overview.producers.length})` },
                    { id: 'events', label: `Events & Videos (${overview.communityPosts.length})` },
                    { id: 'awards', label: `Awards Nominees (${overview.awardsNominees.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setContentSubTab(t.id)}
                    className={`rounded-sm px-3 py-1.5 text-xs font-medium ${
                      contentSubTab === t.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {contentSubTab === 'uploads' && (
                <div className="console-panel rounded-lg p-5 space-y-3">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Front Page Music &amp; Visual Uploads
                  </h3>
                  <div className="space-y-2.5">
                    {overview.frontpageUploads.map((u) => (
                      <div
                        key={u.id}
                        className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white">{u.title}</div>
                          <div className="text-slate-400">
                            {u.artistName} · {u.genre} · Visual: {u.visualType} ·{' '}
                            {u.playsCount} plays
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleUploadFeatured(u)}
                            className={`rounded-sm px-3 py-1.5 text-[11px] font-semibold ${
                              u.featuredOnFrontPage
                                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                                : 'tactile-btn text-slate-300'
                            }`}
                          >
                            {u.featuredOnFrontPage ? 'Featured on Home' : 'Hidden from Home'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteUpload(u)}
                            className="tactile-btn rounded-sm p-1.5 text-rose-400"
                            aria-label={`Delete ${u.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {overview.frontpageUploads.length === 0 && (
                      <p className="text-xs text-slate-500">No front-page music uploads yet.</p>
                    )}
                  </div>
                </div>
              )}

              {contentSubTab === 'producers' && (
                <div className="console-panel rounded-lg p-5 space-y-3">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Verified Studio Producers
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {overview.producers.map((p) => (
                      <div key={p.id} className="console-well rounded-md p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-white text-sm">{p.name}</div>
                          <span className="font-mono text-slate-400">{p.region}</span>
                        </div>
                        <div className="text-slate-400">{p.specialties}</div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleProducer(p, 'featured')}
                            className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold ${
                              p.featured
                                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                                : 'tactile-btn text-slate-400'
                            }`}
                          >
                            {p.featured ? 'Featured on Home' : 'Feature'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleProducer(p, 'verified')}
                            className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold ${
                              p.verified
                                ? 'bg-blue-500/20 text-blue-200 border border-blue-500/40'
                                : 'tactile-btn text-slate-400'
                            }`}
                          >
                            {p.verified ? 'Verified' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleProducer(p, 'openForCollab')}
                            className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold ${
                              p.openForCollab
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                                : 'tactile-btn text-slate-400'
                            }`}
                          >
                            {p.openForCollab ? 'Open for Collab' : 'Closed'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {contentSubTab === 'events' && (
                <div className="console-panel rounded-lg p-5 space-y-3">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Live Events, Takeovers &amp; Video Posts
                  </h3>
                  <div className="space-y-2.5">
                    {overview.communityPosts.map((post) => (
                      <div
                        key={post.id}
                        className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-[10px] uppercase text-blue-400">
                            {post.postType} · {post.genre || 'General'} · {post.scheduledDate || 'Live'}
                          </div>
                          <div className="font-semibold text-white">{post.title}</div>
                          <div className="truncate text-slate-400">{post.body}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCommunityPost(post)}
                          className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1.5 text-[11px] text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {contentSubTab === 'awards' && (
                <div className="console-panel rounded-lg p-5 space-y-3">
                  <h3 className="font-display text-2xl font-bold text-white">
                    AI Music Awards Nominees
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {overview.awardsNominees.map((nom) => (
                      <div
                        key={nom.id}
                        className="console-well flex items-center justify-between gap-3 rounded-md p-3.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] text-blue-400">{nom.category}</div>
                          <div className="font-semibold text-white">{nom.nomineeName}</div>
                          <div className="font-mono text-slate-400 tabular-nums">
                            {nom.votesCount.toLocaleString()} votes
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleAwardFinalist(nom)}
                          className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1.5 text-[11px] font-semibold ${
                            nom.finalist
                              ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                              : 'tactile-btn text-slate-400'
                          }`}
                        >
                          {nom.finalist ? <Check className="h-3 w-3" /> : <Award className="h-3 w-3" />}
                          {nom.finalist ? 'Finalist' : 'Set Finalist'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: BROADCAST OPERATIONS, LEGAL, AI SCHEDULE & USERS RBAC */}
          {activeTab === 'operations' && <AdminControlCenter />}
        </section>
      </div>
    </div>
  );
};
