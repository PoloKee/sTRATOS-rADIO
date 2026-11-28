import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { RadioProvider, useRadio } from './context/RadioContext';
import type { NavSection } from './types/radio';
import { Navbar } from './components/Navbar';
import { PersistentPlayer } from './components/PersistentPlayer';
import { Footer } from './components/Footer';
import { HomeView } from './views/HomeView';
import { ChannelsView } from './views/ChannelsView';
import { DirectoryView } from './views/DirectoryView';
import { ChartsAwardsView } from './views/ChartsAwardsView';
import { PortalsView } from './views/PortalsView';
import { AboutRightsView } from './views/AboutRightsView';

const StratosShell: React.FC = () => {
  const { data, loading, error, refreshData, toastMessage } = useRadio();

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [subTab, setSubTab] = useState<string | undefined>(undefined);
  const [focusedStationId, setFocusedStationId] = useState<number | null>(null);
  const [focusedArtistId, setFocusedArtistId] = useState<number | null>(null);
  const [focusedProducerId, setFocusedProducerId] = useState<number | null>(null);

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
    navigate('directory', 'artists');
  };

  const handleSelectArtistName = (artistName: string) => {
    const found = data?.artists.find(
      (a) => a.name.toLowerCase() === artistName.toLowerCase(),
    );
    if (found) {
      setFocusedArtistId(found.id);
    }
    navigate('directory', 'artists');
  };

  const handleSelectProducer = (producerId: number) => {
    setFocusedProducerId(producerId);
    navigate('directory', 'producers');
  };

  return (
    <div className="min-h-screen bg-[#06080D] text-[#F1F5F9] flex flex-col">
      <Navbar activeSection={activeSection} onNavigate={navigate} />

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
                Reconnect to STRATOS Network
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
                key={`dir-${subTab ?? 'artists'}-${focusedArtistId ?? 0}-${focusedProducerId ?? 0}`}
                initialTab={subTab}
                initialArtistId={focusedArtistId}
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
            {activeSection === 'about' && <AboutRightsView onNavigate={navigate} />}
          </>
        )}
      </main>

      <Footer onNavigate={navigate} />

      <PersistentPlayer
        onSelectArtistName={handleSelectArtistName}
        onOpenChannel={handleSelectStation}
      />

      {/* Non-intrusive Broadcast Notification Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 max-w-sm rounded-md border border-blue-500/40 bg-[#0D1322]/95 px-4 py-3 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <RadioProvider>
        <StratosShell />
      </RadioProvider>
    </AuthProvider>
  );
}
