import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Layout,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_SITE_CMS_CONFIG,
  type SiteCmsConfig,
} from '../../lib/siteCmsDefaults';
import type { Station } from '../../types/radio';
import { StudioArtwork } from '../StudioArtwork';

interface AdminSiteCmsPanelProps {
  siteConfig: SiteCmsConfig;
  stations: Station[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onRefreshAll: () => Promise<void>;
  showToast: (msg: string) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });
}

type CmsSectionTab = 'brand' | 'hero' | 'sections' | 'pages' | 'footer';

export const AdminSiteCmsPanel: React.FC<AdminSiteCmsPanelProps> = ({
  siteConfig,
  stations,
  apiFetch,
  onRefreshAll,
  showToast,
}) => {
  const [draft, setDraft] = useState<SiteCmsConfig>(siteConfig);
  const [sectionTab, setSectionTab] = useState<CmsSectionTab>('hero');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  useEffect(() => {
    setDraft(siteConfig);
  }, [siteConfig]);

  const updateField = <K extends keyof SiteCmsConfig>(key: K, value: SiteCmsConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleImageUpload = async (
    field:
      | 'heroImageUrl'
      | 'artistOfMonthImageUrl'
      | 'poloEnergyFallbackImageUrl'
      | 'eventsHeaderImageUrl',
    file: File | null,
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a PNG, JPG, or WEBP image file.');
      return;
    }
    setUploadingField(field);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload-media', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, kind: 'image' }),
      });
      updateField(field, res.url);
      showToast('Image uploaded. Click "Save All Site Changes" to publish.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch<{ siteConfig: SiteCmsConfig }>('/api/admin/site-config', {
        method: 'PATCH',
        body: JSON.stringify(draft),
      });
      showToast('Site-wide changes saved and published live.');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save site configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await apiFetch<{ siteConfig: SiteCmsConfig }>('/api/admin/site-config/reset', {
        method: 'POST',
      });
      setDraft(res.siteConfig || DEFAULT_SITE_CMS_CONFIG);
      showToast('Site CMS restored to default Polo Energy settings.');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not reset site configuration.');
    } finally {
      setResetting(false);
    }
  };

  const renderImagePicker = (
    label: string,
    field:
      | 'heroImageUrl'
      | 'artistOfMonthImageUrl'
      | 'poloEnergyFallbackImageUrl'
      | 'eventsHeaderImageUrl',
    hint: string,
  ) => (
    <div className="console-well rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-white">{label}</div>
          <div className="text-[11px] text-slate-400">{hint}</div>
        </div>
        <label className="tactile-btn inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold text-blue-300 hover:text-white">
          <Upload className="h-3.5 w-3.5" />
          {uploadingField === field ? 'Uploading...' : 'Upload Picture'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              void handleImageUpload(field, f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
        <div className="h-24 w-full overflow-hidden rounded-md border border-slate-800 sm:col-span-4">
          <StudioArtwork
            src={draft[field]}
            title={label}
            accentColor={draft.primaryAccentColor}
            className="h-full w-full"
          />
        </div>
        <div className="sm:col-span-8 space-y-1.5">
          <label className="block text-[11px] text-slate-400">Picture URL or Uploaded Path</label>
          <input
            type="text"
            value={draft[field]}
            onChange={(e) => updateField(field, e.target.value)}
            placeholder="/uploads/... or https://..."
            className="w-full rounded-md border border-slate-700 bg-[#06080D] px-3 py-2 font-mono text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const toggleItems: { key: keyof SiteCmsConfig; label: string; desc: string }[] = [
    {
      key: 'showPromoArea',
      label: 'Front-Page Promotional Area',
      desc: 'Show the admin-managed promotional banner and media cards (pictures, music, YouTube videos).',
    },
    {
      key: 'showDualSpotlight',
      label: 'Newly Emerged AI Artists (Left) & AI Artist of the Month (Right)',
      desc: 'Dual spotlight showcase featuring emerging talent and the monthly featured artist.',
    },
    {
      key: 'showFrontPageUploader',
      label: 'Front-Page Music & YouTube Visual Uploader',
      desc: 'Interactive uploader allowing tracks and picture/YouTube visuals on the homepage.',
    },
    {
      key: 'showFlagshipChannels',
      label: 'Flagship Broadcast Channels & Yellow AI Top 40 Highlight',
      desc: 'Show the highlighted station banner and live flagship channel grid.',
    },
    {
      key: 'showRotationTable',
      label: 'Global Broadcast Rotation Table',
      desc: 'Live track rotation table with BPM, genre, plays, and instant playback.',
    },
    {
      key: 'showPoloEnergyFeature',
      label: 'Polo Energy 7-Day Spotlight Feature',
      desc: 'Editorial spotlight card highlighting Polo Energy featured artist rotation.',
    },
    {
      key: 'showProducersEvents',
      label: 'Featured Producers & Live Events / Takeovers',
      desc: 'Two-column showcase of verified studio producers and scheduled broadcast events.',
    },
    {
      key: 'showCtaBanner',
      label: 'Bottom Creator Call-to-Action Banner',
      desc: 'Closing call-to-action directing artists to apply and submit masters.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-800 bg-[#06080D] p-1">
          {(
            [
              { id: 'hero', label: 'Front Page Hero & Pictures', icon: ImageIcon },
              { id: 'sections', label: 'Front Page Sections & Toggles', icon: Layout },
              { id: 'brand', label: 'Brand & Theme Colors', icon: Palette },
              { id: 'pages', label: 'All Other Pages Copy', icon: Globe },
              { id: 'footer', label: 'Footer & Copyright', icon: Sparkles },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSectionTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  sectionTab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetting ? 'Resetting...' : 'Reset Defaults'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Publishing...' : 'Save All Site Changes'}
          </button>
        </div>
      </div>

      {/* TAB: FRONT PAGE HERO & PICTURES */}
      {sectionTab === 'hero' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="console-panel rounded-lg p-5 lg:col-span-7 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">
              Front Page Hero Text &amp; Buttons
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Hero Eyebrow Line</label>
                <input
                  type="text"
                  value={draft.heroEyebrow}
                  onChange={(e) => updateField('heroEyebrow', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Main Hero Headline</label>
                <input
                  type="text"
                  value={draft.heroHeadline}
                  onChange={(e) => updateField('heroHeadline', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-sm font-semibold text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Hero Subheadline</label>
                <textarea
                  rows={3}
                  value={draft.heroSubheadline}
                  onChange={(e) => updateField('heroSubheadline', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Primary CTA Button</label>
                  <input
                    type="text"
                    value={draft.heroPrimaryCtaLabel}
                    onChange={(e) => updateField('heroPrimaryCtaLabel', e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Secondary CTA Button</label>
                  <input
                    type="text"
                    value={draft.heroSecondaryCtaLabel}
                    onChange={(e) => updateField('heroSecondaryCtaLabel', e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Explore Channels CTA</label>
                  <input
                    type="text"
                    value={draft.heroExploreCtaLabel}
                    onChange={(e) => updateField('heroExploreCtaLabel', e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200 mb-3">
                  Hero Network Metric Strip (4 Columns)
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Stat 1 Value &amp; Label</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draft.heroStat1Value}
                        onChange={(e) => updateField('heroStat1Value', e.target.value)}
                        className="console-well w-20 rounded-md px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <input
                        type="text"
                        value={draft.heroStat1Label}
                        onChange={(e) => updateField('heroStat1Label', e.target.value)}
                        className="console-well flex-1 rounded-md px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Stat 2 Label (Live Listeners)</label>
                    <input
                      type="text"
                      value={draft.heroStat2Label}
                      onChange={(e) => updateField('heroStat2Label', e.target.value)}
                      className="console-well w-full rounded-md px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Stat 3 Label (Tracks Count)</label>
                    <input
                      type="text"
                      value={draft.heroStat3Label}
                      onChange={(e) => updateField('heroStat3Label', e.target.value)}
                      className="console-well w-full rounded-md px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Stat 4 Value &amp; Label</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draft.heroStat4Value}
                        onChange={(e) => updateField('heroStat4Value', e.target.value)}
                        className="console-well w-20 rounded-md px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <input
                        type="text"
                        value={draft.heroStat4Label}
                        onChange={(e) => updateField('heroStat4Label', e.target.value)}
                        className="console-well flex-1 rounded-md px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="console-panel rounded-lg p-5 lg:col-span-5 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">
              Site-Wide Pictures &amp; Visual Banners
            </h3>
            {renderImagePicker(
              'Front Page Hero Background Photo',
              'heroImageUrl',
              'Full-bleed broadcast studio photo behind the homepage hero.',
            )}
            {renderImagePicker(
              'AI Artist of the Month Fallback Portrait',
              'artistOfMonthImageUrl',
              'Used on the right-hand spotlight if the monthly artist has no custom portrait.',
            )}
            {renderImagePicker(
              'Polo Energy 7-Day Spotlight Photo',
              'poloEnergyFallbackImageUrl',
              'Editorial feature portrait for the Polo Energy Spotlight block.',
            )}
            {renderImagePicker(
              'Live Events & Takeovers Header Photo',
              'eventsHeaderImageUrl',
              'Visual banner atop the homepage Live Events & Takeovers column.',
            )}
          </div>
        </div>
      )}

      {/* TAB: FRONT PAGE SECTIONS & VISIBILITY TOGGLES */}
      {sectionTab === 'sections' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="console-panel rounded-lg p-5 lg:col-span-6 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">
              Front Page Section Visibility Toggles
            </h3>
            <p className="text-xs text-slate-400">
              Show or hide any block on the homepage instantly. Changes go live across all visitors after saving.
            </p>
            <div className="space-y-2.5">
              {toggleItems.map((item) => {
                const enabled = Boolean(draft[item.key]);
                return (
                  <div
                    key={item.key}
                    className="console-well flex items-center justify-between gap-4 rounded-md p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{item.label}</div>
                      <div className="text-[11px] text-slate-400">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateField(item.key, (!enabled) as never)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                        enabled
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {enabled ? 'Visible' : 'Hidden'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="console-panel rounded-lg p-5 lg:col-span-6 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">
              Front Page Section Headings &amp; Highlight Station
            </h3>

            <div>
              <label className="block text-xs font-semibold text-amber-300 mb-1">
                Homepage Highlighted Station (Yellow Banner Feature)
              </label>
              <select
                value={draft.flagshipHighlightStationSlug}
                onChange={(e) => updateField('flagshipHighlightStationSlug', e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              >
                {stations.map((st) => (
                  <option key={st.id} value={st.slug}>
                    {st.name} ({st.genre} · {st.listenersCount.toLocaleString()} live)
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-400">
                Edit this station’s live listener count, yellow background color, Listen button, description, and global options inside the Station Template &amp; Field Registry tab.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-800 pt-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Promo Area Eyebrow</label>
                <input
                  type="text"
                  value={draft.promoAreaEyebrow}
                  onChange={(e) => updateField('promoAreaEyebrow', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Promo Area Headline</label>
                <input
                  type="text"
                  value={draft.promoAreaHeadline}
                  onChange={(e) => updateField('promoAreaHeadline', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Promo Area Subheadline</label>
              <input
                type="text"
                value={draft.promoAreaSubheadline}
                onChange={(e) => updateField('promoAreaSubheadline', e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-800 pt-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Newly Emerged Eyebrow</label>
                <input
                  type="text"
                  value={draft.newlyEmergedEyebrow}
                  onChange={(e) => updateField('newlyEmergedEyebrow', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Newly Emerged Title</label>
                <input
                  type="text"
                  value={draft.newlyEmergedTitle}
                  onChange={(e) => updateField('newlyEmergedTitle', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Artist of the Month Eyebrow</label>
                <input
                  type="text"
                  value={draft.artistOfMonthEyebrow}
                  onChange={(e) => updateField('artistOfMonthEyebrow', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Polo Energy Spotlight Eyebrow</label>
                <input
                  type="text"
                  value={draft.poloEnergyEyebrow}
                  onChange={(e) => updateField('poloEnergyEyebrow', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-800 pt-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Flagship Channels Title</label>
                <input
                  type="text"
                  value={draft.flagshipSectionTitle}
                  onChange={(e) => updateField('flagshipSectionTitle', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Rotation Table Title</label>
                <input
                  type="text"
                  value={draft.rotationSectionTitle}
                  onChange={(e) => updateField('rotationSectionTitle', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Producers Section Title</label>
                <input
                  type="text"
                  value={draft.producersSectionTitle}
                  onChange={(e) => updateField('producersSectionTitle', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Events Section Title</label>
                <input
                  type="text"
                  value={draft.eventsSectionTitle}
                  onChange={(e) => updateField('eventsSectionTitle', e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2.5">
              <div className="text-xs font-semibold text-slate-200">Bottom Call-To-Action Banner</div>
              <input
                type="text"
                value={draft.ctaBannerEyebrow}
                onChange={(e) => updateField('ctaBannerEyebrow', e.target.value)}
                placeholder="CTA Eyebrow"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={draft.ctaBannerHeadline}
                onChange={(e) => updateField('ctaBannerHeadline', e.target.value)}
                placeholder="CTA Headline"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={draft.ctaBannerBody}
                onChange={(e) => updateField('ctaBannerBody', e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={draft.ctaBannerPrimaryLabel}
                  onChange={(e) => updateField('ctaBannerPrimaryLabel', e.target.value)}
                  placeholder="Primary Button Label"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={draft.ctaBannerSecondaryLabel}
                  onChange={(e) => updateField('ctaBannerSecondaryLabel', e.target.value)}
                  placeholder="Secondary Button Label"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: BRAND & THEME COLORS */}
      {sectionTab === 'brand' && (
        <div className="console-panel rounded-lg p-6 max-w-3xl space-y-5">
          <h3 className="font-display text-2xl font-bold text-white">
            Global Brand Identity &amp; Theme Palette
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Platform Name</label>
              <input
                type="text"
                value={draft.brandName}
                onChange={(e) => updateField('brandName', e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Top Navbar Wordmark</label>
              <input
                type="text"
                value={draft.brandShortTitle}
                onChange={(e) => updateField('brandShortTitle', e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Primary Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.primaryAccentColor}
                  onChange={(e) => updateField('primaryAccentColor', e.target.value)}
                  className="h-10 w-14 rounded-md border border-slate-700 bg-[#06080D] p-1"
                />
                <input
                  type="text"
                  value={draft.primaryAccentColor}
                  onChange={(e) => updateField('primaryAccentColor', e.target.value)}
                  className="console-well flex-1 rounded-md px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Site Canvas Background Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.canvasBgColor}
                  onChange={(e) => updateField('canvasBgColor', e.target.value)}
                  className="h-10 w-14 rounded-md border border-slate-700 bg-[#06080D] p-1"
                />
                <input
                  type="text"
                  value={draft.canvasBgColor}
                  onChange={(e) => updateField('canvasBgColor', e.target.value)}
                  className="console-well flex-1 rounded-md px-3 py-2 font-mono text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ALL OTHER PAGES COPY */}
      {sectionTab === 'pages' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">Channels Directory Page</h4>
            <input
              type="text"
              value={draft.channelsPageEyebrow}
              onChange={(e) => updateField('channelsPageEyebrow', e.target.value)}
              placeholder="Eyebrow"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={draft.channelsPageTitle}
              onChange={(e) => updateField('channelsPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={2}
              value={draft.channelsPageSubtitle}
              onChange={(e) => updateField('channelsPageSubtitle', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">Artist &amp; Creator Directory Page</h4>
            <input
              type="text"
              value={draft.directoryPageEyebrow}
              onChange={(e) => updateField('directoryPageEyebrow', e.target.value)}
              placeholder="Eyebrow"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={draft.directoryPageTitle}
              onChange={(e) => updateField('directoryPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">Charts &amp; Awards Page</h4>
            <input
              type="text"
              value={draft.chartsPageEyebrow}
              onChange={(e) => updateField('chartsPageEyebrow', e.target.value)}
              placeholder="Eyebrow"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={draft.chartsPageTitle}
              onChange={(e) => updateField('chartsPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">Creator &amp; Listener Portals Page</h4>
            <input
              type="text"
              value={draft.portalsPageEyebrow}
              onChange={(e) => updateField('portalsPageEyebrow', e.target.value)}
              placeholder="Eyebrow"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={draft.portalsPageTitle}
              onChange={(e) => updateField('portalsPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">HelpHub &amp; Setup Page</h4>
            <input
              type="text"
              value={draft.helphubPageTitle}
              onChange={(e) => updateField('helphubPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={2}
              value={draft.helphubPageSubtitle}
              onChange={(e) => updateField('helphubPageSubtitle', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="console-panel rounded-lg p-5 space-y-3">
            <h4 className="font-display text-xl font-bold text-white">Legal Contracts &amp; Rights Page</h4>
            <input
              type="text"
              value={draft.aboutPageTitle}
              onChange={(e) => updateField('aboutPageTitle', e.target.value)}
              placeholder="Page Title"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={2}
              value={draft.aboutPageSubtitle}
              onChange={(e) => updateField('aboutPageSubtitle', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      )}

      {/* TAB: FOOTER & COPYRIGHT */}
      {sectionTab === 'footer' && (
        <div className="console-panel rounded-lg p-6 max-w-3xl space-y-4">
          <h3 className="font-display text-2xl font-bold text-white">
            Global Footer &amp; Ownership Copyright
          </h3>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Footer Mission Tagline</label>
            <textarea
              rows={2}
              value={draft.footerTagline}
              onChange={(e) => updateField('footerTagline', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Primary Contact Email</label>
            <input
              type="email"
              value={draft.footerContactEmail}
              onChange={(e) => updateField('footerContactEmail', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Copyright &amp; Ownership Notice</label>
            <textarea
              rows={3}
              value={draft.footerCopyrightText}
              onChange={(e) => updateField('footerCopyrightText', e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
