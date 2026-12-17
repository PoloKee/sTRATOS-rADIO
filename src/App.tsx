import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { GmailProvider } from './context/GmailContext';
import { RadioProvider, useRadio } from './context/RadioContext';
import type { NavSection } from './types/radio';
import { Navbar } from './components/Navbar';
import { PersistentPlayer } from './components/PersistentPlayer';
import { Footer } from './components/Footer';
import { OllamaAssistantWidget } from './components/OllamaAssistantWidget';
import { HomeView } from './views/HomeView';
import { ChannelsView } from './views/ChannelsView';
import { DirectoryView } from './views/DirectoryView';
import { ChartsAwardsView } from './views/ChartsAwardsView';
import { PortalsView } from './views/PortalsView';
import { HelpHubView } from './views/HelpHubView';
import { AboutRightsView } from './views/AboutRightsView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { WatchLiveView } from './views/WatchLiveView';
import { BroadcastStudioView } from './views/BroadcastStudioView';
import { GuestGreenRoomView } from './views/GuestGreenRoomView';
import { ErrorBoundary } from './components/ErrorBoundary';

const PoloEnergyShell: React.FC = () => {
  const { data, loading, error, refreshData, toastMessage } = useRadio();

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [subTab, setSubTab] = useState<string | undefined>(undefined);
  const [focusedStationId, setFocusedStationId] = useState<number | null>(null);
  const [focusedArtistId, setFocusedArtistId] = useState<number | null>(null);
  const [focusedArtistGenre, setFocusedArtistGenre] = useState<string | null>(null);
  const [focusedProducerId, setFocusedProducerId] = useState<number | null>(null);
  const [assistantOpenSignal, setAssistantOpenSignal] = useState(0);
  const [guestToken, setGuestToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('guestToken');
    } catch {
      return null;
    }
  });

  const navigate = (section: NavSection, nextSubTab?: string) => {
    setActiveSection(section);
    setSubTab(nextSubTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectStation = (stationId: number) => {
    setFocusedStationId(stationId);
    navigate('channels');
  };

  const handleSelectArtist = (artistId: number) => {
    setFocusedArtistId(artistId);
    setFocusedArtistGenre(null);
    navigate('directory', 'artists');
  };

  const handleSelectArtistGenre = (genre: string) => {
    setFocusedArtistId(null);
    setFocusedArtistGenre(genre);
    navigate('directory', 'artists');
  };

  const handleSelectArtistName = (artistName: string) => {
    const found = data?.artists.find(
      (a) => a.name.toLowerCase() === artistName.toLowerCase(),
    );
    if (found) {
      setFocusedArtistId(found.id);
    }
    setFocusedArtistGenre(null);
    navigate('directory', 'artists');
  };

  const handleSelectProducer = (producerId: number) => {
    setFocusedProducerId(producerId);
    navigate('directory', 'producers');
  };

  const canvasBg = data?.siteConfig?.canvasBgColor || '#06080D';

  if (guestToken) {
    return (
      <GuestGreenRoomView
        guestToken={guestToken}
        onExitToSite={() => {
          setGuestToken(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  return (
    <div
      className="min-h-screen text-[#F1F5F9] flex flex-col"
      style={{ backgroundColor: canvasBg }}
    >
      <Navbar
        activeSection={activeSection}
        onNavigate={navigate}
        onSelectArtist={handleSelectArtist}
        onSelectArtistGenre={handleSelectArtistGenre}
      />

      <main className="flex-1">
        {loading && !data ? (
          <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 space-y-6">
            <div className="h-10 w-64 animate-pulse rounded-md bg-slate-800/70" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-lg bg-slate-900/80 lg:col-span-7" />
              <div className="h-72 animate-pulse rounded-lg bg-slate-900/80 lg:col-span-5" />
            </div>
          </div>
        ) : error && !data ? (
          <div className="mx-auto max-w-xl px-5 py-20 text-center">
            <div className="console-panel rounded-lg p-8 space-y-4">
              <h2 className="font-display text-3xl font-bold text-white">
                Broadcast Feed Interrupted
              </h2>
              <p className="text-sm text-slate-400">{error}</p>
              <button
                type="button"
                onClick={() => void refreshData()}
                className="tactile-btn-primary rounded-md px-5 py-2.5 text-xs font-semibold text-white"
              >
                Reconnect to Polo Energy AI Radio Platform
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeSection === 'home' && (
              <HomeView
                onNavigate={navigate}
                onSelectArtist={handleSelectArtist}
                onSelectProducer={handleSelectProducer}
                onSelectStation={handleSelectStation}
              />
            )}
            {activeSection === 'channels' && (
              <ChannelsView
                key={`ch-${focusedStationId ?? 'all'}`}
                initialStationId={focusedStationId}
                onNavigate={navigate}
              />
            )}
            {activeSection === 'directory' && (
              <DirectoryView
                key={`dir-${subTab ?? 'artists'}-${focusedArtistId ?? 0}-${focusedArtistGenre ?? 'all'}-${focusedProducerId ?? 0}`}
                initialTab={subTab}
                initialArtistId={focusedArtistId}
                initialGenre={focusedArtistGenre}
                initialProducerId={focusedProducerId}
                onSelectStation={handleSelectStation}
              />
            )}
            {activeSection === 'charts' && (
              <ChartsAwardsView key={`charts-${subTab ?? 'charts'}`} initialTab={subTab} />
            )}
            {activeSection === 'portals' && (
              <PortalsView key={`portal-${subTab ?? 'listener'}`} initialTab={subTab} />
            )}
            {activeSection === 'helphub' && (
              <HelpHubView
                key={`helphub-${subTab ?? 'pictures'}`}
                initialTab={subTab}
                onNavigate={navigate}
                onOpenAssistant={() => setAssistantOpenSignal((n) => n + 1)}
              />
            )}
            {activeSection === 'about' && <AboutRightsView onNavigate={navigate} />}
            {activeSection === 'watch' && <WatchLiveView onNavigate={navigate} />}
            {activeSection === 'studio' && <BroadcastStudioView onNavigate={navigate} />}
            {activeSection === 'admin' && (
              <AdminDashboardView
                key={`admin-${subTab ?? 'overview'}`}
                initialTab={subTab}
                onNavigate={navigate}
              />
            )}
          </>
        )}
      </main>

      <Footer onNavigate={navigate} />

      <OllamaAssistantWidget
        onNavigate={navigate}
        externalOpenSignal={assistantOpenSignal}
      />

      <PersistentPlayer
        onSelectArtistName={handleSelectArtistName}
        onOpenChannel={handleSelectStation}
      />

      {/* Non-intrusive Broadcast Notification Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-40 right-5 z-50 max-w-sm rounded-md border border-blue-500/40 bg-[#0D1322]/95 px-4 py-3 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <GmailProvider>
          <RadioProvider>
            <PoloEnergyShell />
          </RadioProvider>
        </GmailProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
