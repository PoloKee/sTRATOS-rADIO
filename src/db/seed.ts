import { db } from './index.ts';
import {
  artists,
  assistantKnowledge,
  awardsNominees,
  broadcastSchedules,
  communityPosts,
  frontpageUploads,
  legalDocuments,
  playlists,
  producers,
  promotionalItems,
  royaltySplits,
  siteSettings,
  stationFieldRegistry,
  stationTemplates,
  stations,
  trackComments,
  tracks,
} from './schema.ts';
import { LEGAL_DOCUMENT_SEEDS } from './legalSeeds.ts';
import { ensureStudioTablesSeeded } from './studioSeeds.ts';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults.ts';
import { sql } from 'drizzle-orm';

const ASSETS = {
  heroStudio: '/src/assets/images/hero_broadcast_studio_1795842091073.jpg',
  hiphop: '/src/assets/images/station_hiphop_monolith_1795842091503.jpg',
  electronic: '/src/assets/images/station_electronic_prism_1795842092693.jpg',
  lofi: '/src/assets/images/station_lofi_nocturne_1795842093918.jpg',
  artistPortrait: '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',
  producerConsole: '/src/assets/images/producer_modular_console_1795842094778.jpg',
};

const STATION_SEEDS = [
  // 30 Main Music Channels
  { slug: 'ai-top-40', name: 'AI Top 40', category: 'main', genre: 'Pop / Charts', mood: 'Uplifting', energy: 'HIGH ENERGY', era: '2026 Current', instrumentation: 'Vocal Synth & Modern Percussion', language: 'Global / English', region: 'Global', accentColor: '#FACC15', bgColor: '#2B2105', listenButtonLabel: 'Listen Live', listenButtonColor: '#FACC15', tagline: 'High Energy Global Countdown · 24/7 Live', artworkUrl: ASSETS.electronic, description: 'Global flagship countdown of the most-played AI-assisted pop, crossover, and charting singles across 140 countries.', programmingMode: 'Trending Music', bpmBase: 122, musicalKey: 'Fm', synthPreset: 'pop', featured: true, trending: true, listenersCount: 18420, totalPlays: 2418900 },
  { slug: 'ai-pop-radio', name: 'AI Pop Radio', category: 'main', genre: 'Pop', mood: 'Radiant', energy: 'High Energy', era: '2026 Current', instrumentation: 'Polished Vocal Synthesis', language: 'English', region: 'North America', accentColor: '#EC4899', artworkUrl: null, description: 'Hook-forward futuristic pop, hyper-melodic anthems, and breakout vocalists shaping modern AI radio.', programmingMode: 'Continuous Rotation', bpmBase: 118, musicalKey: 'C', synthPreset: 'pop', featured: false, trending: true, listenersCount: 11290, totalPlays: 1482000 },
  { slug: 'ai-hip-hop-radio', name: 'AI Hip-Hop Radio', category: 'main', genre: 'Hip-Hop', mood: 'Confident', energy: 'High Energy', era: '2026 Current', instrumentation: '808 Bass & Boom-Bap Drums', language: 'English', region: 'North America', accentColor: '#2563EB', artworkUrl: ASSETS.hiphop, description: 'Heavy-hitting AI hip-hop, lyrical showcases, and next-wave beatmakers broadcasting commercial-grade bars 24/7.', programmingMode: 'Curated Programming', bpmBase: 92, musicalKey: 'Cm', synthPreset: 'hiphop', featured: true, trending: true, listenersCount: 16840, totalPlays: 2104500 },
  { slug: 'ai-rnb-radio', name: 'AI R&B Radio', category: 'main', genre: 'R&B', mood: 'Velvet', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Warm Rhodes & Lush Harmonies', language: 'English', region: 'Global', accentColor: '#8B5CF6', artworkUrl: null, description: 'Silk-smooth alternative R&B, neo-soul vocal textures, and late-night melodic arrangements.', programmingMode: 'Continuous Rotation', bpmBase: 86, musicalKey: 'Ebm', synthPreset: 'lofi', featured: true, trending: false, listenersCount: 9640, totalPlays: 1194000 },
  { slug: 'ai-rap-radio', name: 'AI Rap Radio', category: 'main', genre: 'Rap', mood: 'Focused', energy: 'High Energy', era: '2026 Current', instrumentation: 'Hard Drums & Brass Stabs', language: 'English', region: 'North America', accentColor: '#6366F1', artworkUrl: ASSETS.hiphop, description: 'Unfiltered lyricism, rapid-fire flows, and independent rap voices discovered on the Polo Energy AI Radio Platform.', programmingMode: 'Continuous Rotation', bpmBase: 96, musicalKey: 'Gm', synthPreset: 'hiphop', featured: false, trending: true, listenersCount: 8910, totalPlays: 984200 },
  { slug: 'ai-trap-radio', name: 'AI Trap Radio', category: 'main', genre: 'Trap', mood: 'Nocturnal', energy: 'Peak', era: '2026 Current', instrumentation: 'Sub-808 & Rolling Hi-Hats', language: 'English', region: 'North America', accentColor: '#7C3AED', artworkUrl: null, description: 'Sub-rattling trap instrumentals, dark synth bells, and Atlanta-to-Tokyo studio crossovers.', programmingMode: 'Trending Music', bpmBase: 140, musicalKey: 'F#m', synthPreset: 'hiphop', featured: false, trending: true, listenersCount: 10450, totalPlays: 1320100 },
  { slug: 'ai-drill-radio', name: 'AI Drill Radio', category: 'main', genre: 'Drill', mood: 'Intense', energy: 'Peak', era: '2026 Current', instrumentation: 'Sliding 808s & Dark Strings', language: 'English', region: 'Europe', accentColor: '#DC2626', artworkUrl: null, description: 'UK, NY, and global drill rhythms anchored by gliding sub-bass architecture and razor-sharp snares.', programmingMode: 'Continuous Rotation', bpmBase: 142, musicalKey: 'Dm', synthPreset: 'hiphop', featured: false, trending: false, listenersCount: 6420, totalPlays: 721900 },
  { slug: 'ai-electronic-radio', name: 'AI Electronic Radio', category: 'main', genre: 'Electronic', mood: 'Kinetic', energy: 'High Energy', era: 'Future Wave', instrumentation: 'Modular Synths & Digital Percussion', language: 'Instrumental / Global', region: 'Europe', accentColor: '#0EA5E9', artworkUrl: ASSETS.electronic, description: 'Cutting-edge modular synthesis, futuristic electronica, and spatial sound design curated for audiophiles.', programmingMode: 'Curated Programming', bpmBase: 126, musicalKey: 'Am', synthPreset: 'electronic', featured: true, trending: true, listenersCount: 15210, totalPlays: 1965400 },
  { slug: 'ai-dance-radio', name: 'AI Dance Radio', category: 'main', genre: 'Dance', mood: 'Euphoric', energy: 'Peak', era: '2026 Current', instrumentation: 'Vocal Chops & Four-on-the-Floor', language: 'Global / English', region: 'Europe', accentColor: '#06B6D4', artworkUrl: null, description: 'High-velocity vocal dance anthems and club-ready crossovers mixed seamlessly around the clock.', programmingMode: 'Continuous Rotation', bpmBase: 128, musicalKey: 'Bm', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 9320, totalPlays: 1082000 },
  { slug: 'ai-house-radio', name: 'AI House Radio', category: 'main', genre: 'House', mood: 'Groovy', energy: 'High Energy', era: '2026 Current', instrumentation: 'Deep Organ Bass & Crisp Hats', language: 'Global / English', region: 'Europe', accentColor: '#2563EB', artworkUrl: ASSETS.electronic, description: 'Deep house, melodic tech-house, and Afro-house grooves engineered for continuous club propulsion.', programmingMode: 'Continuous Rotation', bpmBase: 124, musicalKey: 'Cm', synthPreset: 'electronic', featured: false, trending: true, listenersCount: 11850, totalPlays: 1412500 },
  { slug: 'ai-techno-radio', name: 'AI Techno Radio', category: 'main', genre: 'Techno', mood: 'Hypnotic', energy: 'Peak', era: 'Future Wave', instrumentation: 'Analog Acid 303 & Industrial Kick', language: 'Instrumental', region: 'Europe', accentColor: '#4F46E5', artworkUrl: null, description: 'Berlin-inspired warehouse techno, hypnotic arpeggios, and precision industrial soundscapes.', programmingMode: 'Curated Programming', bpmBase: 134, musicalKey: 'Fm', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 8740, totalPlays: 991200 },
  { slug: 'ai-edm-radio', name: 'AI EDM Radio', category: 'main', genre: 'EDM', mood: 'Anthemic', energy: 'Peak', era: '2026 Current', instrumentation: 'Supersaw Leads & Festival Drops', language: 'Global / English', region: 'Global', accentColor: '#3B82F6', artworkUrl: null, description: 'Mainstage festival energy, soaring melodic drops, and widescreen electronic production.', programmingMode: 'Continuous Rotation', bpmBase: 130, musicalKey: 'G', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 9810, totalPlays: 1140000 },
  { slug: 'ai-rock-radio', name: 'AI Rock Radio', category: 'main', genre: 'Rock', mood: 'Driving', energy: 'High Energy', era: 'Timeless', instrumentation: 'Electric Guitar & Acoustic Drums', language: 'English', region: 'North America', accentColor: '#EF4444', artworkUrl: null, description: 'Modern arena rock, neural-modeled tube amplifiers, and gritty independent rock songwriting.', programmingMode: 'Continuous Rotation', bpmBase: 124, musicalKey: 'Em', synthPreset: 'rock', featured: false, trending: false, listenersCount: 6890, totalPlays: 814000 },
  { slug: 'ai-alternative-radio', name: 'AI Alternative Radio', category: 'main', genre: 'Alternative', mood: 'Atmospheric', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Reverb Guitars & Analog Synths', language: 'English', region: 'Global', accentColor: '#64748B', artworkUrl: null, description: 'Left-of-center indie, shoegaze, post-punk revival, and genre-blurring alternative AI bands.', programmingMode: 'Curated Programming', bpmBase: 112, musicalKey: 'Dm', synthPreset: 'rock', featured: false, trending: false, listenersCount: 5430, totalPlays: 618000 },
  { slug: 'ai-metal-radio', name: 'AI Metal Radio', category: 'main', genre: 'Metal', mood: 'Aggressive', energy: 'Peak', era: '2026 Current', instrumentation: 'Down-Tuned Riffing & Double Kick', language: 'English', region: 'Europe', accentColor: '#991B1B', artworkUrl: null, description: 'Progressive metal, djent precision, and symphonic heavy arrangements forged by AI-native guitarists.', programmingMode: 'Continuous Rotation', bpmBase: 148, musicalKey: 'Em', synthPreset: 'rock', featured: false, trending: false, listenersCount: 4920, totalPlays: 562000 },
  { slug: 'ai-country-radio', name: 'AI Country Radio', category: 'main', genre: 'Country', mood: 'Warm', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Acoustic Guitar & Pedal Steel', language: 'English', region: 'North America', accentColor: '#D97706', artworkUrl: null, description: 'Story-first modern country, Americana ballads, and Nashville-ready songwriting collaborations.', programmingMode: 'Continuous Rotation', bpmBase: 102, musicalKey: 'G', synthPreset: 'rock', featured: false, trending: false, listenersCount: 4780, totalPlays: 540200 },
  { slug: 'ai-gospel-radio', name: 'AI Gospel Radio', category: 'main', genre: 'Gospel', mood: 'Inspirational', energy: 'Mid-Tempo', era: 'Timeless', instrumentation: 'Hammond Organ & Choir Harmonies', language: 'English', region: 'Global', accentColor: '#F59E0B', artworkUrl: null, description: 'Uplifting contemporary gospel, choral arrangements, and soulful inspirational broadcasts.', programmingMode: 'Continuous Rotation', bpmBase: 88, musicalKey: 'Ab', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 4120, totalPlays: 489000 },
  { slug: 'ai-jazz-radio', name: 'AI Jazz Radio', category: 'main', genre: 'Jazz', mood: 'Sophisticated', energy: 'Chill', era: 'Timeless', instrumentation: 'Upright Bass, Brass & Rhodes', language: 'Instrumental', region: 'Global', accentColor: '#B45309', artworkUrl: ASSETS.lofi, description: 'Modern nu-jazz, improvised harmonic progressions, and nocturnal quartet sessions.', programmingMode: 'Curated Programming', bpmBase: 94, musicalKey: 'Dm', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 5980, totalPlays: 712400 },
  { slug: 'ai-blues-radio', name: 'AI Blues Radio', category: 'main', genre: 'Blues', mood: 'Soulful', energy: 'Mid-Tempo', era: 'Timeless', instrumentation: 'Tube Guitar & Warm Bass', language: 'English', region: 'North America', accentColor: '#1D4ED8', artworkUrl: null, description: 'Electric Delta blues, smoky late-night grooves, and expressive guitar-led storytelling.', programmingMode: 'Continuous Rotation', bpmBase: 84, musicalKey: 'Am', synthPreset: 'rock', featured: false, trending: false, listenersCount: 3640, totalPlays: 415000 },
  { slug: 'ai-classical-radio', name: 'AI Classical Radio', category: 'main', genre: 'Classical', mood: 'Contemplative', energy: 'Chill', era: 'Timeless', instrumentation: 'Chamber Strings & Grand Piano', language: 'Instrumental', region: 'Europe', accentColor: '#94A3B8', artworkUrl: null, description: 'Contemporary neo-classical compositions, orchestral suites, and solo piano miniatures.', programmingMode: 'Curated Programming', bpmBase: 72, musicalKey: 'Cm', synthPreset: 'ambient', featured: false, trending: false, listenersCount: 5210, totalPlays: 642000 },
  { slug: 'ai-reggae-radio', name: 'AI Reggae Radio', category: 'main', genre: 'Reggae', mood: 'Sunlit', energy: 'Mid-Tempo', era: 'Timeless', instrumentation: 'Off-Beat Skank & Deep Dub Bass', language: 'Global / English', region: 'Caribbean & Americas', accentColor: '#16A34A', artworkUrl: null, description: 'Roots reggae, dub echo chambers, and dancehall rhythms mixed with clean digital precision.', programmingMode: 'Continuous Rotation', bpmBase: 78, musicalKey: 'Gm', synthPreset: 'afro', featured: false, trending: false, listenersCount: 4480, totalPlays: 512000 },
  { slug: 'ai-latin-radio', name: 'AI Latin Radio', category: 'main', genre: 'Latin', mood: 'Vibrant', energy: 'High Energy', era: '2026 Current', instrumentation: 'Dembow Percussion & Nylon Guitar', language: 'Spanish / Bilingual', region: 'Latin America', accentColor: '#EA580C', artworkUrl: null, description: 'Reggaeton, Latin trap, alt-bachata, and futuristic urbano streaming across the Americas and Spain.', programmingMode: 'Trending Music', bpmBase: 98, musicalKey: 'Bm', synthPreset: 'afro', featured: false, trending: true, listenersCount: 9120, totalPlays: 1128000 },
  { slug: 'ai-afrobeats-radio', name: 'AI Afrobeats Radio', category: 'main', genre: 'Afrobeats', mood: 'Magnetic', energy: 'High Energy', era: '2026 Current', instrumentation: 'Log Drums, Shakers & Plucks', language: 'Multilingual', region: 'Africa & Global', accentColor: '#059669', artworkUrl: null, description: 'Lagos-to-London Afrobeats, Amapiano log-drum grooves, and vibrant Afro-fusion breakthroughs.', programmingMode: 'Trending Music', bpmBase: 112, musicalKey: 'F#m', synthPreset: 'afro', featured: true, trending: true, listenersCount: 12340, totalPlays: 1580400 },
  { slug: 'ai-world-music-radio', name: 'AI World Music Radio', category: 'main', genre: 'World', mood: 'Expansive', energy: 'Mid-Tempo', era: 'Timeless', instrumentation: 'Global Acoustic & Hybrid Synths', language: 'Multilingual', region: 'Global', accentColor: '#0D9488', artworkUrl: null, description: 'Cross-cultural collaborations uniting kora, oud, sitar, and Andean percussion with modern synthesis.', programmingMode: 'Curated Programming', bpmBase: 104, musicalKey: 'Dm', synthPreset: 'afro', featured: false, trending: false, listenersCount: 4670, totalPlays: 534000 },
  { slug: 'ai-lofi-radio', name: 'AI Lo-Fi Radio', category: 'main', genre: 'Lo-Fi', mood: 'Focused', energy: 'Chill', era: 'Timeless', instrumentation: 'Tape Rhodes & Dusty Percussion', language: 'Instrumental', region: 'Asia-Pacific', accentColor: '#6366F1', artworkUrl: ASSETS.lofi, description: 'Analog-saturated beats for deep focus, nocturnal coding, and studio decompression.', programmingMode: 'Continuous Rotation', bpmBase: 80, musicalKey: 'Fm', synthPreset: 'lofi', featured: true, trending: true, listenersCount: 14980, totalPlays: 2290100 },
  { slug: 'ai-ambient-radio', name: 'AI Ambient Radio', category: 'main', genre: 'Ambient', mood: 'Serene', energy: 'Chill', era: 'Future Wave', instrumentation: 'Granular Pads & Harmonic Drones', language: 'Instrumental', region: 'Global', accentColor: '#0284C7', artworkUrl: null, description: 'Beatless spatial environments, generative harmonic washes, and restorative studio soundscapes.', programmingMode: 'Continuous Rotation', bpmBase: 66, musicalKey: 'C', synthPreset: 'ambient', featured: false, trending: false, listenersCount: 7420, totalPlays: 924000 },
  { slug: 'ai-cinematic-radio', name: 'AI Cinematic Radio', category: 'main', genre: 'Cinematic', mood: 'Epic', energy: 'Mid-Tempo', era: 'Future Wave', instrumentation: 'Hybrid Orchestra & Sub Pulses', language: 'Instrumental', region: 'Global', accentColor: '#7C3AED', artworkUrl: ASSETS.heroStudio, description: 'Widescreen sci-fi scores, trailer percussion, and atmospheric film cues composed by AI screen composers.', programmingMode: 'Curated Programming', bpmBase: 90, musicalKey: 'Dm', synthPreset: 'ambient', featured: false, trending: true, listenersCount: 8340, totalPlays: 1024000 },
  { slug: 'ai-experimental-radio', name: 'AI Experimental Radio', category: 'main', genre: 'Experimental', mood: 'Avant-Garde', energy: 'Mid-Tempo', era: 'Future Wave', instrumentation: 'Deconstructed Synthesis & Foley', language: 'Global', region: 'Global', accentColor: '#A855F7', artworkUrl: null, description: 'Boundary-pushing sonic architecture, microtonal synthesis, and uncategorizable audio art.', programmingMode: 'Curated Programming', bpmBase: 116, musicalKey: 'F#m', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 4180, totalPlays: 468000 },
  { slug: 'ai-instrumental-radio', name: 'AI Instrumental Radio', category: 'main', genre: 'Instrumental', mood: 'Clean', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Multi-Genre Instrumentals', language: 'Instrumental', region: 'Global', accentColor: '#475569', artworkUrl: null, description: 'Pure composition without vocals—spanning orchestral hip-hop, guitar post-rock, and modular grooves.', programmingMode: 'Continuous Rotation', bpmBase: 100, musicalKey: 'Am', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 6210, totalPlays: 745000 },
  { slug: 'ai-underground-radio', name: 'AI Underground Radio', category: 'main', genre: 'Underground', mood: 'Raw', energy: 'High Energy', era: 'Future Wave', instrumentation: 'Leftfield Bass & Club Breaks', language: 'Global', region: 'Europe', accentColor: '#E11D48', artworkUrl: null, description: 'Raw nocturnal club culture, jungle breaks, grime, and unsigned underground sound systems.', programmingMode: 'Curated Programming', bpmBase: 136, musicalKey: 'Gm', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 5890, totalPlays: 681000 },

  // 16 Specialized Stations
  { slug: 'new-artist-radio', name: 'New Artist Radio', category: 'specialty', genre: 'Multi-Genre', mood: 'Fresh', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Debut Submissions', language: 'Global', region: 'Global', accentColor: '#2563EB', artworkUrl: null, description: '100% dedicated to first-time verified artists approved onto the Polo Energy AI Radio Platform.', programmingMode: 'New Releases', bpmBase: 114, musicalKey: 'Cm', synthPreset: 'pop', featured: true, trending: true, listenersCount: 10840, totalPlays: 1280000 },
  { slug: 'independent-artist-radio', name: 'Independent Artist Radio', category: 'specialty', genre: 'Independent', mood: 'Authentic', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Self-Released Masters', language: 'Global', region: 'Global', accentColor: '#3B82F6', artworkUrl: null, description: 'Zero major-label gatekeepers—independent creators maintaining full ownership of their masters.', programmingMode: 'Continuous Rotation', bpmBase: 108, musicalKey: 'Am', synthPreset: 'rock', featured: false, trending: false, listenersCount: 7850, totalPlays: 892000 },
  { slug: 'producer-showcase', name: 'Producer Showcase', category: 'specialty', genre: 'Instrumentals / Beats', mood: 'Precision', energy: 'High Energy', era: '2026 Current', instrumentation: 'Studio Beats & Stems', language: 'Instrumental', region: 'Global', accentColor: '#8B5CF6', artworkUrl: ASSETS.producerConsole, description: 'Non-stop spotlight on top AI music producers, beat catalogues, and open collaboration instrumentals.', programmingMode: 'Producer Spotlight', bpmBase: 94, musicalKey: 'Fm', synthPreset: 'hiphop', featured: true, trending: true, listenersCount: 9410, totalPlays: 1145000 },
  { slug: 'underground-discovery', name: 'Underground Discovery', category: 'specialty', genre: 'Discovery', mood: 'Curious', energy: 'Mid-Tempo', era: 'Future Wave', instrumentation: 'Emerging Leftfield', language: 'Global', region: 'Global', accentColor: '#6366F1', artworkUrl: null, description: 'Algorithmic fairness meets human curation to surface under-10k-play hidden gems.', programmingMode: 'Curated Programming', bpmBase: 118, musicalKey: 'Dm', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 5120, totalPlays: 590000 },
  { slug: 'emerging-voices', name: 'Emerging Voices', category: 'specialty', genre: 'Vocal Showcase', mood: 'Expressive', energy: 'Mid-Tempo', era: '2026 Current', instrumentation: 'Vocal-Forward Production', language: 'Multilingual', region: 'Global', accentColor: '#EC4899', artworkUrl: null, description: 'Highlighting breakthrough AI-augmented vocalists from Seoul, Lagos, London, São Paulo, and Atlanta.', programmingMode: 'Artist Spotlight', bpmBase: 102, musicalKey: 'Eb', synthPreset: 'pop', featured: false, trending: true, listenersCount: 7340, totalPlays: 842000 },
  { slug: 'ai-music-premieres', name: 'AI Music Premieres', category: 'specialty', genre: 'Premieres', mood: 'Anticipated', energy: 'High Energy', era: '2026 Current', instrumentation: 'First-Play Exclusives', language: 'Global', region: 'Global', accentColor: '#2563EB', artworkUrl: ASSETS.heroStudio, description: 'Scheduled world premieres and live release countdowns hosted directly with creators.', programmingMode: 'Special Events', bpmBase: 120, musicalKey: 'Cm', synthPreset: 'electronic', featured: true, trending: true, listenersCount: 13200, totalPlays: 1620000 },
  { slug: 'global-hits', name: 'Global Hits', category: 'specialty', genre: 'International', mood: 'Energetic', energy: 'High Energy', era: '2026 Current', instrumentation: 'Cross-Border Hits', language: 'Multilingual', region: 'Global', accentColor: '#0EA5E9', artworkUrl: null, description: 'Cross-continental chart leaders spanning Afrobeats, K-Synth, Latin Urbano, and Euro-House.', programmingMode: 'Trending Music', bpmBase: 116, musicalKey: 'Gm', synthPreset: 'afro', featured: false, trending: true, listenersCount: 11640, totalPlays: 1490000 },
  { slug: 'instrumental-sessions', name: 'Instrumental Sessions', category: 'specialty', genre: 'Instrumental', mood: 'Studio', energy: 'Chill', era: 'Timeless', instrumentation: 'Live-Modeled Instruments', language: 'Instrumental', region: 'Global', accentColor: '#475569', artworkUrl: null, description: 'Extended instrumental sessions recorded for studio heads, filmmakers, and lyricists.', programmingMode: 'Continuous Rotation', bpmBase: 88, musicalKey: 'Dm', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 4890, totalPlays: 560000 },
  { slug: 'chill-lounge', name: 'Chill Lounge', category: 'specialty', genre: 'Downtempo', mood: 'Relaxed', energy: 'Chill', era: 'Timeless', instrumentation: 'Warm Pads & Subtle Percussion', language: 'Global', region: 'Global', accentColor: '#06B6D4', artworkUrl: ASSETS.lofi, description: 'Downtempo electronica, Balearic grooves, and effortless architectural ambiance.', programmingMode: 'Continuous Rotation', bpmBase: 92, musicalKey: 'Ab', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 8120, totalPlays: 980000 },
  { slug: 'workout-radio', name: 'Workout Radio', category: 'specialty', genre: 'High-Tempo Mix', mood: 'Driven', energy: 'Peak', era: '2026 Current', instrumentation: 'Driving Bass & 135+ BPM', language: 'English', region: 'Global', accentColor: '#EF4444', artworkUrl: null, description: 'Relentless high-BPM hip-hop, drum & bass, and peak techno engineered for athletic endurance.', programmingMode: 'Curated Programming', bpmBase: 140, musicalKey: 'Fm', synthPreset: 'electronic', featured: false, trending: false, listenersCount: 7920, totalPlays: 932000 },
  { slug: 'party-radio', name: 'Party Radio', category: 'specialty', genre: 'Club / Party', mood: 'Celebratory', energy: 'Peak', era: '2026 Current', instrumentation: 'Upbeat Dance & Hip-Hop', language: 'Global', region: 'Global', accentColor: '#D946EF', artworkUrl: null, description: 'Non-stop weekend energy blending dancefloor anthems, bounce, and club remixes.', programmingMode: 'Continuous Rotation', bpmBase: 126, musicalKey: 'C', synthPreset: 'pop', featured: false, trending: false, listenersCount: 8450, totalPlays: 1012000 },
  { slug: 'late-night-radio', name: 'Late Night Radio', category: 'specialty', genre: 'Nocturnal', mood: 'Midnight', energy: 'Chill', era: 'Future Wave', instrumentation: 'Sub-Bass & Moody Keys', language: 'Global', region: 'Global', accentColor: '#4338CA', artworkUrl: null, description: 'After-hours R&B, deep atmospheric trap, and midnight city drive textures.', programmingMode: 'Scheduled Shows', bpmBase: 84, musicalKey: 'Cm', synthPreset: 'lofi', featured: false, trending: true, listenersCount: 10190, totalPlays: 1340000 },
  { slug: 'love-songs-radio', name: 'Love Songs Radio', category: 'specialty', genre: 'Ballads / Soul', mood: 'Intimate', energy: 'Chill', era: 'Timeless', instrumentation: 'Piano, Strings & Soul Vocals', language: 'English', region: 'Global', accentColor: '#E11D48', artworkUrl: null, description: 'Timeless romantic ballads, neo-soul duets, and heartfelt acoustic-AI arrangements.', programmingMode: 'Continuous Rotation', bpmBase: 76, musicalKey: 'Eb', synthPreset: 'lofi', featured: false, trending: false, listenersCount: 5340, totalPlays: 645000 },
  { slug: 'throwback-sounds', name: 'Throwback Sounds', category: 'specialty', genre: 'Retro Fusion', mood: 'Nostalgic', energy: 'Mid-Tempo', era: 'Throwback', instrumentation: '80s/90s Analog Modeling', language: 'English', region: 'Global', accentColor: '#F59E0B', artworkUrl: null, description: '90s golden-era boom-bap, 80s synthwave, and vintage funk reimagined with modern mastering.', programmingMode: 'Curated Programming', bpmBase: 104, musicalKey: 'Gm', synthPreset: 'pop', featured: false, trending: false, listenersCount: 6780, totalPlays: 812000 },
  { slug: 'experimental-sounds', name: 'Experimental Sounds', category: 'specialty', genre: 'Sonic Lab', mood: 'Abstract', energy: 'Mid-Tempo', era: 'Future Wave', instrumentation: 'Spatial Audio & Modular', language: 'Instrumental', region: 'Global', accentColor: '#7C3AED', artworkUrl: null, description: 'Live sound-design laboratory broadcasting generative modular pieces and electro-acoustic studies.', programmingMode: 'Scheduled Shows', bpmBase: 110, musicalKey: 'F#m', synthPreset: 'ambient', featured: false, trending: false, listenersCount: 3820, totalPlays: 421000 },
  { slug: 'soundtrack-radio', name: 'Soundtrack Radio', category: 'specialty', genre: 'Score / OST', mood: 'Narrative', energy: 'Mid-Tempo', era: 'Timeless', instrumentation: 'Symphonic & Synth Score', language: 'Instrumental', region: 'Global', accentColor: '#3B82F6', artworkUrl: null, description: 'Original scores for indie cinema, interactive worlds, and narrative audio dramas.', programmingMode: 'Curated Programming', bpmBase: 86, musicalKey: 'Dm', synthPreset: 'ambient', featured: false, trending: false, listenersCount: 6410, totalPlays: 789000 },
];

export async function ensureDatabaseSeeded() {
  try {
    const countRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(stations);
    if ((countRes[0]?.count ?? 0) > 0) {
      await ensureExtendedTablesSeeded();
      return;
    }

    const insertedStations = await db
      .insert(stations)
      .values(STATION_SEEDS)
      .returning();

    const stationBySlug = new Map(insertedStations.map((s) => [s.slug, s.id]));

    const insertedArtists = await db
      .insert(artists)
      .values([
        {
          slug: 'kairo-vance',
          name: 'Kairo Vance',
          avatarUrl: ASSETS.artistPortrait,
          bio: 'Berlin-born electronic composer and vocal architect blending analog modular racks with neural vocal harmonies. Featured in the Polo Energy 7-Day Global Rotation for his debut LP "Signal Horizon".',
          genres: 'Electronic, Melodic Techno, Ambient',
          region: 'Berlin, Germany',
          verified: true,
          featured: true,
          artistOfTheWeek: true,
          followersCount: 148200,
          monthlyListeners: 642900,
          socialLinks: JSON.stringify({ website: 'https://kairovance.studio', handle: '@kairovance' }),
          upcomingRelease: 'Signal Horizon (Deluxe Spatial Edition) — Dec 12',
          interviewSummary: 'On building tactile hardware arrangements first and training bespoke vocal stems strictly on self-recorded studio sessions.',
        },
        {
          slug: 'nyx-solaris',
          name: 'Nyx Solaris',
          avatarUrl: ASSETS.hiphop,
          bio: 'Atlanta-based hip-hop lyricist and AI sonic designer pairing razor-sharp cadences with obsidian 808 architecture.',
          genres: 'Hip-Hop, Trap, Rap',
          region: 'Atlanta, USA',
          verified: true,
          featured: true,
          artistOfTheWeek: false,
          followersCount: 214500,
          monthlyListeners: 918400,
          socialLinks: JSON.stringify({ handle: '@nyxsolaris' }),
          upcomingRelease: 'Monolith Frequency EP — Jan 09',
          interviewSummary: 'Pioneering transparent rights declarations across 14 global hip-hop channels.',
        },
        {
          slug: 'sora-takahashi',
          name: 'Sora Takahashi',
          avatarUrl: ASSETS.lofi,
          bio: 'Tokyo nocturnal producer and Lo-Fi jazz multi-instrumentalist crafting analog reel-to-reel studies for late-night global radio.',
          genres: 'Lo-Fi, Jazz, Chill',
          region: 'Tokyo, Japan',
          verified: true,
          featured: true,
          artistOfTheWeek: false,
          followersCount: 179300,
          monthlyListeners: 812000,
          socialLinks: JSON.stringify({ handle: '@soratakahashi.fm' }),
          upcomingRelease: 'Shibuya Rain Tape Vol. 4',
          interviewSummary: null,
        },
        {
          slug: 'amara-kone',
          name: 'Amara Koné',
          avatarUrl: null,
          bio: 'Lagos and London Afrobeats vocalist fusing Amapiano log drums with expansive neo-soul vocal synthesis.',
          genres: 'Afrobeats, R&B, Global Hits',
          region: 'Lagos, Nigeria',
          verified: true,
          featured: true,
          artistOfTheWeek: false,
          followersCount: 196400,
          monthlyListeners: 884200,
          socialLinks: JSON.stringify({ handle: '@amarakone' }),
          upcomingRelease: 'Golden Meridian Single',
          interviewSummary: null,
        },
        {
          slug: 'velvet-circuit',
          name: 'Velvet Circuit',
          avatarUrl: ASSETS.electronic,
          bio: 'Duo of sound engineers from Montreal merging widescreen synth-pop hooks with precision club percussion.',
          genres: 'Pop, Dance, House',
          region: 'Montreal, Canada',
          verified: true,
          featured: true,
          artistOfTheWeek: false,
          followersCount: 132800,
          monthlyListeners: 590300,
          socialLinks: JSON.stringify({ handle: '@velvetcircuit' }),
          upcomingRelease: 'Glass Resonance Tour Mix',
          interviewSummary: null,
        },
        {
          slug: 'mateo-valdez',
          name: 'Mateo Valdez',
          avatarUrl: null,
          bio: 'Medellín urbano vocalist and AI vocal-stack pioneer pushing bilingual reggaeton and nocturnal Latin R&B.',
          genres: 'Latin, R&B, Pop',
          region: 'Medellín, Colombia',
          verified: true,
          featured: false,
          artistOfTheWeek: false,
          followersCount: 118900,
          monthlyListeners: 521600,
          socialLinks: JSON.stringify({ handle: '@mateovaldez' }),
          upcomingRelease: 'Noche Eléctrica',
          interviewSummary: null,
        },
        {
          slug: 'elena-rostova',
          name: 'Elena Rostova',
          avatarUrl: null,
          bio: 'Conservatory-trained string arranger writing hybrid orchestral cinema scores with generative harmonic counterpoint.',
          genres: 'Cinematic, Classical, Soundtrack',
          region: 'Vienna, Austria',
          verified: true,
          featured: false,
          artistOfTheWeek: false,
          followersCount: 84200,
          monthlyListeners: 410500,
          socialLinks: JSON.stringify({ handle: '@elenarostova' }),
          upcomingRelease: 'Orbital Suite No. 2',
          interviewSummary: null,
        },
        {
          slug: 'axiom-hollow',
          name: 'Axiom Hollow',
          avatarUrl: null,
          bio: 'Sheffield alternative rock collective combining analog tube distortion with neural drum rooms and atmospheric synths.',
          genres: 'Alternative, Rock, Experimental',
          region: 'Sheffield, UK',
          verified: true,
          featured: false,
          artistOfTheWeek: false,
          followersCount: 71600,
          monthlyListeners: 318900,
          socialLinks: JSON.stringify({ handle: '@axiomhollow' }),
          upcomingRelease: 'Static Architecture LP',
          interviewSummary: null,
        },
      ])
      .returning();

    const artistBySlug = new Map(insertedArtists.map((a) => [a.slug, a]));

    const insertedProducers = await db
      .insert(producers)
      .values([
        {
          slug: 'koda-808',
          name: 'KODA 808',
          avatarUrl: ASSETS.producerConsole,
          bio: 'Executive beatmaker and sound architect with 42 Polo Energy radio placements across Hip-Hop, Trap, and Drill stations.',
          specialties: 'Trap 808 Design, Dark Cinematic Rap, Drill Percussion',
          dawTools: 'Ableton Live 12 · Hardware Modular · Neural Stem Mastering',
          region: 'Atlanta, USA',
          verified: true,
          featured: true,
          beatsCount: 128,
          radioPlacements: 42,
          openForCollab: true,
          portfolioUrl: 'https://poloenergy.radio/producers/koda-808',
        },
        {
          slug: 'linnea-berg',
          name: 'Linnea Berg',
          avatarUrl: ASSETS.electronic,
          bio: 'Stockholm melodic house and pop producer specializing in crystalline synth sound design and spatial radio mastering.',
          specialties: 'Melodic House, Synth-Pop, Spatial Mastering',
          dawTools: 'Logic Pro · Prophet-6 · Custom DSP Chains',
          region: 'Stockholm, Sweden',
          verified: true,
          featured: true,
          beatsCount: 94,
          radioPlacements: 36,
          openForCollab: true,
          portfolioUrl: 'https://poloenergy.radio/producers/linnea-berg',
        },
        {
          slug: 'tunde-beats',
          name: 'Tunde Meridian',
          avatarUrl: null,
          bio: 'Afrobeats and Amapiano rhythm architect bridging live talking-drum percussion with contemporary club bass.',
          specialties: 'Afrobeats, Amapiano, Afro-House',
          dawTools: 'FL Studio · Analog Percussion · AI Groove Quantizer',
          region: 'Lagos / London',
          verified: true,
          featured: true,
          beatsCount: 112,
          radioPlacements: 29,
          openForCollab: true,
          portfolioUrl: 'https://poloenergy.radio/producers/tunde-beats',
        },
        {
          slug: 'haru-tape',
          name: 'Haru TapeWorks',
          avatarUrl: ASSETS.lofi,
          bio: 'Reel-to-reel specialist crafting dusty jazz-hop instrumentals, Fender Rhodes loops, and late-night vocal beds.',
          specialties: 'Lo-Fi Hip-Hop, Neo-Soul Keys, Analog Tape Mastering',
          dawTools: 'Revox PR99 · MPC Live · Custom Tape Saturation',
          region: 'Osaka, Japan',
          verified: true,
          featured: true,
          beatsCount: 164,
          radioPlacements: 51,
          openForCollab: true,
          portfolioUrl: 'https://poloenergy.radio/producers/haru-tape',
        },
        {
          slug: 'marcus-velour',
          name: 'Marcus Velour',
          avatarUrl: null,
          bio: 'R&B and neo-soul arranger known for lush chord voicings, tight pocket basslines, and intimate vocal production.',
          specialties: 'Alternative R&B, Neo-Soul, Acoustic Hybrids',
          dawTools: 'Pro Tools · Moog Subsequent 37 · Studio Vocal Chains',
          region: 'Toronto, Canada',
          verified: true,
          featured: false,
          beatsCount: 78,
          radioPlacements: 24,
          openForCollab: true,
          portfolioUrl: 'https://poloenergy.radio/producers/marcus-velour',
        },
        {
          slug: 'daria-novak',
          name: 'Daria Novak',
          avatarUrl: null,
          bio: 'Cinematic trailer and Berlin techno engineer designing subterranean sub-bass arrays and orchestral hybrids.',
          specialties: 'Cinematic Score, Warehouse Techno, Sound Design',
          dawTools: 'Cubase · Eurorack 12U · Dolby Atmos Renderer',
          region: 'Berlin, Germany',
          verified: true,
          featured: false,
          beatsCount: 61,
          radioPlacements: 19,
          openForCollab: false,
          portfolioUrl: 'https://poloenergy.radio/producers/daria-novak',
        },
      ])
      .returning();

    const producerBySlug = new Map(insertedProducers.map((p) => [p.slug, p]));

    const trackRows = [
      {
        title: 'Signal Horizon',
        artistId: artistBySlug.get('kairo-vance')?.id ?? null,
        artistName: 'Kairo Vance',
        producerId: producerBySlug.get('daria-novak')?.id ?? null,
        producerName: 'Daria Novak',
        stationId: stationBySlug.get('ai-electronic-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Electronic Radio, AI House Radio, AI Music Premieres',
        genre: 'Electronic',
        subgenre: 'Melodic Techno',
        mood: 'Kinetic',
        language: 'English',
        releaseDate: '2026-11-18',
        durationSec: 234,
        bpm: 126,
        musicalKey: 'Am',
        artworkUrl: ASSETS.electronic,
        description: 'Lead single from Kairo Vance combining modular Eurorack pulses with expansive choral synthesis.',
        isPremiere: true,
        isEditorPick: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Custom Neural Vocal Model (Own Voice) + Eurorack Modular',
        playsCount: 412800,
        favoritesCount: 28400,
      },
      {
        title: 'Obsidian Crown',
        artistId: artistBySlug.get('nyx-solaris')?.id ?? null,
        artistName: 'Nyx Solaris',
        producerId: producerBySlug.get('koda-808')?.id ?? null,
        producerName: 'KODA 808',
        stationId: stationBySlug.get('ai-hip-hop-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Hip-Hop Radio, AI Trap Radio, AI Top 40',
        genre: 'Hip-Hop',
        subgenre: 'Modern Trap',
        mood: 'Confident',
        language: 'English',
        releaseDate: '2026-11-21',
        durationSec: 198,
        bpm: 94,
        musicalKey: 'Cm',
        artworkUrl: ASSETS.hiphop,
        description: 'Precision 808 cadence and brass architecture dominating the Polo Energy Global Hip-Hop rotation.',
        isPremiere: true,
        isEditorPick: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'AI Stem Separation + Original Studio Vocals',
        playsCount: 538400,
        favoritesCount: 39120,
      },
      {
        title: 'Midnight Shinkansen',
        artistId: artistBySlug.get('sora-takahashi')?.id ?? null,
        artistName: 'Sora Takahashi',
        producerId: producerBySlug.get('haru-tape')?.id ?? null,
        producerName: 'Haru TapeWorks',
        stationId: stationBySlug.get('ai-lofi-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Lo-Fi Radio, AI Jazz Radio, Late Night Radio',
        genre: 'Lo-Fi',
        subgenre: 'Jazz-Hop',
        mood: 'Focused',
        language: 'Instrumental',
        releaseDate: '2026-11-12',
        durationSec: 184,
        bpm: 80,
        musicalKey: 'Fm',
        artworkUrl: ASSETS.lofi,
        description: 'Warm analog Rhodes chords tracked onto 1/4-inch tape with soft rain acoustics.',
        isInstrumental: true,
        isEditorPick: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Generative Chord Assistant + Analog Revox Master',
        playsCount: 489200,
        favoritesCount: 34210,
      },
      {
        title: 'Lagos Daylight',
        artistId: artistBySlug.get('amara-kone')?.id ?? null,
        artistName: 'Amara Koné',
        producerId: producerBySlug.get('tunde-beats')?.id ?? null,
        producerName: 'Tunde Meridian',
        stationId: stationBySlug.get('ai-afrobeats-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Afrobeats Radio, Global Hits, AI Top 40',
        genre: 'Afrobeats',
        subgenre: 'Afro-Fusion',
        mood: 'Magnetic',
        language: 'English / Yoruba',
        releaseDate: '2026-11-24',
        durationSec: 206,
        bpm: 112,
        musicalKey: 'F#m',
        artworkUrl: null,
        description: 'Sun-drenched log-drum rhythm and stacked harmonies climbing rapidly across 40+ markets.',
        isPremiere: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Neural Percussion Layering + Studio Vocal Session',
        playsCount: 461900,
        favoritesCount: 31800,
      },
      {
        title: 'Prism Static',
        artistId: artistBySlug.get('velvet-circuit')?.id ?? null,
        artistName: 'Velvet Circuit',
        producerId: producerBySlug.get('linnea-berg')?.id ?? null,
        producerName: 'Linnea Berg',
        stationId: stationBySlug.get('ai-top-40') ?? insertedStations[0].id,
        desiredChannels: 'AI Top 40, AI Pop Radio, AI Dance Radio',
        genre: 'Pop',
        subgenre: 'Synth-Pop',
        mood: 'Radiant',
        language: 'English',
        releaseDate: '2026-11-15',
        durationSec: 212,
        bpm: 122,
        musicalKey: 'Fm',
        artworkUrl: ASSETS.electronic,
        description: 'Shimmering pop anthem currently holding #1 on the Polo Energy Global Top 100 Songs chart.',
        isEditorPick: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'AI Harmony Arranger + Live Synthesizer Tracking',
        playsCount: 624100,
        favoritesCount: 44700,
      },
      {
        title: 'Noche en Medallo',
        artistId: artistBySlug.get('mateo-valdez')?.id ?? null,
        artistName: 'Mateo Valdez',
        producerId: producerBySlug.get('tunde-beats')?.id ?? null,
        producerName: 'Tunde Meridian',
        stationId: stationBySlug.get('ai-latin-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Latin Radio, Global Hits',
        genre: 'Latin',
        subgenre: 'Urbano / Alt-Reggaeton',
        mood: 'Vibrant',
        language: 'Spanish',
        releaseDate: '2026-11-19',
        durationSec: 192,
        bpm: 98,
        musicalKey: 'Bm',
        artworkUrl: null,
        description: 'Hypnotic nocturnal dembow bounce with crystalline nylon guitar harmonics.',
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'AI Vocal Texture Polishing + Acoustic Guitar',
        playsCount: 318500,
        favoritesCount: 21400,
      },
      {
        title: 'Orbital Overture',
        artistId: artistBySlug.get('elena-rostova')?.id ?? null,
        artistName: 'Elena Rostova',
        producerId: producerBySlug.get('daria-novak')?.id ?? null,
        producerName: 'Daria Novak',
        stationId: stationBySlug.get('ai-cinematic-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Cinematic Radio, Soundtrack Radio, AI Classical Radio',
        genre: 'Cinematic',
        subgenre: 'Hybrid Orchestral',
        mood: 'Epic',
        language: 'Instrumental',
        releaseDate: '2026-11-10',
        durationSec: 268,
        bpm: 90,
        musicalKey: 'Dm',
        artworkUrl: ASSETS.heroStudio,
        description: 'Sweeping brass ostinatos and granular cello harmonics composed for widescreen broadcast.',
        isInstrumental: true,
        isEditorPick: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Neural Orchestration Assistant + Live Cello Solos',
        playsCount: 274300,
        favoritesCount: 19800,
      },
      {
        title: 'Velvet Voltage',
        artistId: artistBySlug.get('amara-kone')?.id ?? null,
        artistName: 'Amara Koné',
        producerId: producerBySlug.get('marcus-velour')?.id ?? null,
        producerName: 'Marcus Velour',
        stationId: stationBySlug.get('ai-rnb-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI R&B Radio, Late Night Radio',
        genre: 'R&B',
        subgenre: 'Neo-Soul',
        mood: 'Velvet',
        language: 'English',
        releaseDate: '2026-11-08',
        durationSec: 224,
        bpm: 86,
        musicalKey: 'Ebm',
        artworkUrl: null,
        description: 'Intimate late-night R&B slow burn with warm Moog sub-bass and silk vocal stacks.',
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Studio Vocals + Neural Reverb Modeling',
        playsCount: 295100,
        favoritesCount: 22900,
      },
      {
        title: 'Chrome Skyline (Instrumental)',
        artistId: artistBySlug.get('nyx-solaris')?.id ?? null,
        artistName: 'KODA 808',
        producerId: producerBySlug.get('koda-808')?.id ?? null,
        producerName: 'KODA 808',
        stationId: stationBySlug.get('producer-showcase') ?? insertedStations[0].id,
        desiredChannels: 'Producer Showcase, AI Trap Radio, AI Instrumental Radio',
        genre: 'Trap',
        subgenre: 'Beat Showcase',
        mood: 'Nocturnal',
        language: 'Instrumental',
        releaseDate: '2026-11-22',
        durationSec: 176,
        bpm: 140,
        musicalKey: 'F#m',
        artworkUrl: ASSETS.producerConsole,
        description: 'Open-collab trap instrumental available for verified vocalists on the Polo Energy Producer Board.',
        isInstrumental: true,
        isPromoted: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Hardware Synth + Generative Hi-Hat Pattern Engine',
        playsCount: 248600,
        favoritesCount: 17650,
      },
      {
        title: 'Glass Fracture',
        artistId: artistBySlug.get('axiom-hollow')?.id ?? null,
        artistName: 'Axiom Hollow',
        producerId: producerBySlug.get('linnea-berg')?.id ?? null,
        producerName: 'Linnea Berg',
        stationId: stationBySlug.get('ai-alternative-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Alternative Radio, AI Rock Radio, Independent Artist Radio',
        genre: 'Alternative',
        subgenre: 'Post-Punk Synth',
        mood: 'Atmospheric',
        language: 'English',
        releaseDate: '2026-11-16',
        durationSec: 241,
        bpm: 122,
        musicalKey: 'Em',
        artworkUrl: null,
        description: 'Driving basslines and shimmering shoegaze guitar walls mastered for wide dynamic radio.',
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Neural Amp Modeling + Live Rhythm Section',
        playsCount: 196400,
        favoritesCount: 14200,
      },
      {
        title: 'Subzero Telemetry',
        artistId: artistBySlug.get('kairo-vance')?.id ?? null,
        artistName: 'Kairo Vance',
        producerId: producerBySlug.get('linnea-berg')?.id ?? null,
        producerName: 'Linnea Berg',
        stationId: stationBySlug.get('ai-house-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI House Radio, AI Techno Radio, AI Electronic Radio',
        genre: 'House',
        subgenre: 'Melodic Tech-House',
        mood: 'Hypnotic',
        language: 'Instrumental',
        releaseDate: '2026-11-25',
        durationSec: 256,
        bpm: 124,
        musicalKey: 'Cm',
        artworkUrl: ASSETS.electronic,
        description: 'Peak-hour melodic house roller featured on this week’s Berlin Broadcast Takeover.',
        isInstrumental: true,
        isPremiere: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Modular Hardware + AI Transition Design',
        playsCount: 334900,
        favoritesCount: 24800,
      },
      {
        title: 'Paper Lanterns (Tape Dub)',
        artistId: artistBySlug.get('sora-takahashi')?.id ?? null,
        artistName: 'Sora Takahashi',
        producerId: producerBySlug.get('haru-tape')?.id ?? null,
        producerName: 'Haru TapeWorks',
        stationId: stationBySlug.get('chill-lounge') ?? insertedStations[0].id,
        desiredChannels: 'Chill Lounge, AI Lo-Fi Radio, Instrumental Sessions',
        genre: 'Lo-Fi',
        subgenre: 'Downtempo',
        mood: 'Serene',
        language: 'Instrumental',
        releaseDate: '2026-11-05',
        durationSec: 204,
        bpm: 84,
        musicalKey: 'Ab',
        artworkUrl: ASSETS.lofi,
        description: 'Unwinding tape delay textures and upright bass grooves.',
        isInstrumental: true,
        submissionStatus: 'broadcasting',
        aiToolsUsed: 'Analog Tape Loop + AI Mastering Suite',
        playsCount: 261000,
        favoritesCount: 18400,
      },
      // Pending submissions for immediate Admin Review Queue functionality
      {
        title: 'Neon Meridian (Demo Master)',
        artistId: artistBySlug.get('velvet-circuit')?.id ?? null,
        artistName: 'Velvet Circuit',
        producerId: producerBySlug.get('linnea-berg')?.id ?? null,
        producerName: 'Linnea Berg',
        stationId: stationBySlug.get('ai-music-premieres') ?? insertedStations[0].id,
        desiredChannels: 'AI Music Premieres, AI Electronic Radio, AI Pop Radio',
        genre: 'Electronic',
        subgenre: 'Future Pop',
        mood: 'Euphoric',
        language: 'English',
        releaseDate: '2026-12-04',
        durationSec: 215,
        bpm: 124,
        musicalKey: 'Gm',
        artworkUrl: ASSETS.electronic,
        description: 'Submitted for December World Premiere slot with full commercial stem clearance.',
        isPremiere: true,
        submissionStatus: 'submitted',
        aiToolsUsed: 'Licensed Neural Vocal Harmony + Live Synths',
        playsCount: 0,
        favoritesCount: 0,
      },
      {
        title: 'Iron Pulse (Club Mix)',
        artistId: artistBySlug.get('nyx-solaris')?.id ?? null,
        artistName: 'Nyx Solaris',
        producerId: producerBySlug.get('koda-808')?.id ?? null,
        producerName: 'KODA 808',
        stationId: stationBySlug.get('ai-drill-radio') ?? insertedStations[0].id,
        desiredChannels: 'AI Drill Radio, AI Underground Radio',
        genre: 'Drill',
        subgenre: 'Global Drill',
        mood: 'Intense',
        language: 'English',
        releaseDate: '2026-12-01',
        durationSec: 188,
        bpm: 142,
        musicalKey: 'Dm',
        artworkUrl: ASSETS.hiphop,
        description: 'High-energy underground drill single awaiting final rights & rotation verification.',
        submissionStatus: 'under_review',
        aiToolsUsed: 'Custom Drum Synthesis + Studio Vocal Booth',
        playsCount: 0,
        favoritesCount: 0,
      },
    ];

    const insertedTracks = await db.insert(tracks).values(trackRows).returning();

    // Seed Curated Playlists
    await db.insert(playlists).values([
      {
        name: 'Polo Energy Global Flagship',
        description: 'Editorial showcase uniting top AI artists across Electronic, Hip-Hop, Afrobeats, and Pop.',
        trackIds: JSON.stringify(insertedTracks.slice(0, 6).map((t) => t.id)),
        isCurated: true,
      },
      {
        name: 'Nocturnal Mastering Room',
        description: 'Late-night Lo-Fi, Velvet R&B, and Ambient scores built for deep focus.',
        trackIds: JSON.stringify([insertedTracks[2]?.id, insertedTracks[6]?.id, insertedTracks[7]?.id, insertedTracks[11]?.id].filter(Boolean)),
        isCurated: true,
      },
      {
        name: 'Producer Beat Vault',
        description: 'Verified studio instrumentals and open-collaboration stems ready for vocalists.',
        trackIds: JSON.stringify([insertedTracks[8]?.id, insertedTracks[10]?.id, insertedTracks[2]?.id].filter(Boolean)),
        isCurated: true,
      },
    ]);

    // Seed AI Music Awards Nominees
    await db.insert(awardsNominees).values([
      { category: 'Artist of the Year', nomineeName: 'Kairo Vance', subtitle: 'Electronic / Melodic Techno · Berlin', votesCount: 4820 },
      { category: 'Artist of the Year', nomineeName: 'Nyx Solaris', subtitle: 'Hip-Hop / Trap · Atlanta', votesCount: 5140 },
      { category: 'Artist of the Year', nomineeName: 'Amara Koné', subtitle: 'Afrobeats / R&B · Lagos', votesCount: 4690 },
      { category: 'Producer of the Year', nomineeName: 'KODA 808', subtitle: '42 Global Radio Placements · Atlanta', votesCount: 3910 },
      { category: 'Producer of the Year', nomineeName: 'Linnea Berg', subtitle: '36 Global Radio Placements · Stockholm', votesCount: 3640 },
      { category: 'Producer of the Year', nomineeName: 'Haru TapeWorks', subtitle: '51 Global Radio Placements · Osaka', votesCount: 4120 },
      { category: 'Song of the Year', nomineeName: 'Prism Static — Velvet Circuit', subtitle: 'AI Top 40 · 624K Broadcast Plays', votesCount: 5890 },
      { category: 'Song of the Year', nomineeName: 'Obsidian Crown — Nyx Solaris', subtitle: 'AI Hip-Hop Radio · 538K Plays', votesCount: 5410 },
      { category: 'Song of the Year', nomineeName: 'Signal Horizon — Kairo Vance', subtitle: 'AI Electronic Radio · 412K Plays', votesCount: 4720 },
      { category: 'Best New Artist', nomineeName: 'Mateo Valdez', subtitle: 'Latin Urbano · Medellín', votesCount: 2890 },
      { category: 'Best New Artist', nomineeName: 'Axiom Hollow', subtitle: 'Alternative Rock · Sheffield', votesCount: 2450 },
      { category: 'Best AI Hip-Hop Track', nomineeName: 'Obsidian Crown — Nyx Solaris', subtitle: 'Prod. KODA 808', votesCount: 4120 },
      { category: 'Best AI Hip-Hop Track', nomineeName: 'Chrome Skyline — KODA 808', subtitle: 'Producer Showcase', votesCount: 2940 },
      { category: 'Best AI R&B Track', nomineeName: 'Velvet Voltage — Amara Koné', subtitle: 'Prod. Marcus Velour', votesCount: 3480 },
      { category: 'Best Electronic Production', nomineeName: 'Signal Horizon — Kairo Vance', subtitle: 'Prod. Daria Novak', votesCount: 4310 },
      { category: 'Best Electronic Production', nomineeName: 'Subzero Telemetry — Kairo Vance', subtitle: 'Prod. Linnea Berg', votesCount: 3190 },
      { category: 'Best Experimental Music', nomineeName: 'Orbital Overture — Elena Rostova', subtitle: 'Hybrid Orchestral Cinema', votesCount: 2760 },
      { category: 'Best Album', nomineeName: 'Signal Horizon LP — Kairo Vance', subtitle: '12-Track Spatial Album', votesCount: 3940 },
      { category: 'Best Music Video', nomineeName: 'Obsidian Crown (Director Cut) — Nyx Solaris', subtitle: '4K Generative Architecture Film', votesCount: 3580 },
    ]);

    // Seed Community Posts: Newsroom, Events, Radio Takeovers, Videos, Collab Board, Discussions
    await db.insert(communityPosts).values([
      {
        postType: 'news',
        title: 'Polo Energy AI Radio Platform Expands to 46 Live Genre & Specialty Channels',
        body: 'Independent AI artists and studio producers across 140 countries now have direct submission routes into 30 core genre stations and 16 specialty discovery streams with transparent rotation auditing.',
        authorName: 'Polo Energy Editorial Desk',
        genre: 'Network News',
        scheduledDate: '2026-11-26',
        mediaUrl: ASSETS.heroStudio,
        likesCount: 412,
      },
      {
        postType: 'news',
        title: 'Inside Kairo Vance’s Modular + Neural Vocal Mastering Workflow',
        body: 'Polo Energy’s featured artist breaks down how he records acoustic studio takes first, trains private voice-cloning timbres strictly on his own performances, and mixes for broadcast loudness.',
        authorName: 'Elena Vance · Senior Editor',
        genre: 'Artist Interview',
        scheduledDate: '2026-11-24',
        mediaUrl: ASSETS.artistPortrait,
        likesCount: 328,
      },
      {
        postType: 'news',
        title: 'Transparent Rights Standard 2026: Sample & AI Tool Licensing Checklist',
        body: 'Every submission on Polo Energy AI Radio Platform carries an immutable rights declaration covering master ownership, third-party sample clearance, vocal likeness consent, and commercial AI tool licenses.',
        authorName: 'Rights & Compliance Team',
        genre: 'Music Technology',
        scheduledDate: '2026-11-20',
        mediaUrl: ASSETS.producerConsole,
        likesCount: 289,
      },
      {
        postType: 'event',
        title: 'Global Listening Party: Signal Horizon Spatial Premiere',
        body: 'Join Kairo Vance and producer Daria Novak live in Broadcast Room A for a full album playback, stem breakdown, and listener Q&A.',
        authorName: 'Polo Energy Live Events',
        genre: 'Electronic',
        scheduledDate: '2026-12-02 · 20:00 UTC',
        mediaUrl: ASSETS.electronic,
        likesCount: 540,
      },
      {
        postType: 'event',
        title: 'Producer Beat Battle: 808 Architecture Championship',
        body: '64 verified producers go head-to-head live on Producer Showcase Radio. Finalists earn 30-day flagship rotation and studio mastering grants.',
        authorName: 'KODA 808 · Host',
        genre: 'Hip-Hop / Trap',
        scheduledDate: '2026-12-08 · 19:00 UTC',
        mediaUrl: ASSETS.producerConsole,
        likesCount: 486,
      },
      {
        postType: 'takeover',
        title: 'Radio Takeover: KODA 808 Curates 4 Hours of Atlanta & Global Trap',
        body: 'Exclusive producer takeover on AI Hip-Hop Radio featuring unreleased instrumentals, emerging lyricists, and live mix transitions.',
        authorName: 'KODA 808',
        genre: 'Hip-Hop',
        scheduledDate: 'Friday · 22:00 UTC',
        mediaUrl: ASSETS.hiphop,
        likesCount: 318,
      },
      {
        postType: 'takeover',
        title: 'Nocturnal Tape Session Takeover with Sora Takahashi',
        body: 'Three uninterrupted hours of analog reel-to-reel Lo-Fi and Tokyo Nu-Jazz live on AI Lo-Fi Radio.',
        authorName: 'Sora Takahashi',
        genre: 'Lo-Fi / Jazz',
        scheduledDate: 'Saturday · 01:00 UTC',
        mediaUrl: ASSETS.lofi,
        likesCount: 294,
      },
      {
        postType: 'video',
        title: 'Obsidian Crown — Architectural 4K Visual Album Film',
        body: 'Directed with real-time spatial shaders and brutalist acoustic stage lighting for Nyx Solaris.',
        authorName: 'Nyx Solaris',
        genre: 'Hip-Hop',
        scheduledDate: '03:18 · 4K HDR',
        mediaUrl: ASSETS.hiphop,
        likesCount: 615,
      },
      {
        postType: 'video',
        title: 'Signal Horizon — Live Modular Mastering Room Session',
        body: 'One-take performance inside Berlin Studio 4 showcasing live filter sweeps and synchronized light arrays.',
        authorName: 'Kairo Vance',
        genre: 'Electronic',
        scheduledDate: '04:02 · 4K Atmos',
        mediaUrl: ASSETS.heroStudio,
        likesCount: 522,
      },
      {
        postType: 'video',
        title: 'Modular Patch Matrix — Designing Broadcast Sub-Bass',
        body: 'Behind-the-console studio visual exploring harmonic saturation on analog-digital hybrid racks.',
        authorName: 'Linnea Berg',
        genre: 'Producer Showcase',
        scheduledDate: '05:44 · Studio Film',
        mediaUrl: ASSETS.producerConsole,
        likesCount: 389,
      },
      {
        postType: 'collab',
        title: 'Seeking Multilingual Vocalist for 112 BPM Afrobeats / Amapiano Single',
        body: 'Full commercial stems cleared and mastered at -14 LUFS. 50/50 master split, targeting AI Afrobeats Radio and Global Hits submission.',
        authorName: 'Tunde Meridian',
        genre: 'Afrobeats',
        scheduledDate: 'Open Collaboration',
        likesCount: 84,
      },
      {
        postType: 'collab',
        title: 'Need Lyricist for Dark 140 BPM Cinematic Trap Beat Pack',
        body: '3 beats ready in F#m and Cm. Must provide original vocal recording and sign Polo Energy ownership authorization.',
        authorName: 'KODA 808',
        genre: 'Trap / Rap',
        scheduledDate: 'Open Collaboration',
        likesCount: 112,
      },
      {
        postType: 'discussion',
        title: 'Best Mastering Loudness Targets for Continuous Online Radio Streams?',
        body: 'Comparing -14 LUFS integrated vs -11 LUFS with true peak at -1.0 dBTP so tracks translate cleanly across both studio monitors and mobile listeners.',
        authorName: 'Haru TapeWorks',
        genre: 'Audio Engineering',
        scheduledDate: 'Active Thread',
        likesCount: 97,
      },
    ]);

    await ensureExtendedTablesSeeded();
  } catch (error) {
    console.error('Failed to seed Polo Energy AI Radio Platform database:', error);
    throw error;
  }
}

async function ensureExtendedTablesSeeded() {
  // 1. Upsert all 9 Polo Energy Legal Contracts & Platform Agreements so existing rows stay rebranded
  await db
    .insert(legalDocuments)
    .values(LEGAL_DOCUMENT_SEEDS)
    .onConflictDoUpdate({
      target: legalDocuments.slug,
      set: {
        title: sql`excluded.title`,
        category: sql`excluded.category`,
        version: sql`excluded.version`,
        appliesTo: sql`excluded.applies_to`,
        summary: sql`excluded.summary`,
        fullText: sql`excluded.full_text`,
      },
    });

  // Migrate any legacy seeded STRATOS copy inside existing PostgreSQL records
  await Promise.all([
    db.execute(sql`UPDATE stations SET description = replace(description, 'STRATOS', 'Polo Energy') WHERE description LIKE '%STRATOS%'`),
    db.execute(sql`UPDATE artists SET bio = replace(bio, 'STRATOS', 'Polo Energy') WHERE bio LIKE '%STRATOS%'`),
    db.execute(sql`UPDATE producers SET bio = replace(bio, 'STRATOS', 'Polo Energy'), portfolio_url = replace(portfolio_url, 'stratos.radio', 'poloenergy.radio') WHERE bio LIKE '%STRATOS%' OR portfolio_url LIKE '%stratos.radio%'`),
    db.execute(sql`UPDATE tracks SET description = replace(description, 'STRATOS', 'Polo Energy') WHERE description LIKE '%STRATOS%'`),
    db.execute(sql`UPDATE playlists SET name = replace(name, 'STRATOS', 'Polo Energy') WHERE name LIKE '%STRATOS%'`),
    db.execute(sql`UPDATE community_posts SET title = replace(title, 'STRATOS', 'Polo Energy AI Radio Platform'), body = replace(replace(body, 'STRATOS Radio', 'Polo Energy AI Radio Platform'), 'STRATOS', 'Polo Energy'), author_name = replace(author_name, 'STRATOS', 'Polo Energy') WHERE title LIKE '%STRATOS%' OR body LIKE '%STRATOS%' OR author_name LIKE '%STRATOS%'`),
    db.execute(sql`UPDATE broadcast_schedules SET host_name = replace(host_name, 'STRATOS', 'Polo Energy') WHERE host_name LIKE '%STRATOS%'`),
  ]).catch((err) => {
    console.warn('Brand migration update skipped:', err);
  });

  const [scheduleCountRes, splitCountRes, commentCountRes] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(broadcastSchedules),
    db.select({ count: sql<number>`count(*)::int` }).from(royaltySplits),
    db.select({ count: sql<number>`count(*)::int` }).from(trackComments),
  ]);

  const existingStations = await db.select().from(stations).limit(60);
  const existingTracks = await db.select().from(tracks).limit(30);
  const stationBySlug = new Map(existingStations.map((s) => [s.slug, s.id]));

  // 2. Seed Broadcast Schedules (Scheduled Shows & Takeovers)
  if ((scheduleCountRes[0]?.count ?? 0) === 0 && existingStations.length > 0) {
    const electronicId = stationBySlug.get('ai-electronic-radio') ?? existingStations[0].id;
    const hiphopId = stationBySlug.get('ai-hip-hop-radio') ?? existingStations[0].id;
    const lofiId = stationBySlug.get('ai-lofi-radio') ?? existingStations[0].id;
    const premieresId = stationBySlug.get('ai-music-premieres') ?? existingStations[0].id;
    const sampleTrackIds = existingTracks.slice(0, 4).map((t) => t.id);

    await db.insert(broadcastSchedules).values([
      {
        stationId: electronicId,
        title: 'Berlin Signal Horizon — Live Modular Takeover',
        hostName: 'Kairo Vance',
        blockType: 'radio_takeover',
        scheduledStart: '2026-12-05T20:00:00Z',
        scheduledEnd: '2026-12-05T22:00:00Z',
        trackIds: JSON.stringify(sampleTrackIds),
        policySummary: '60% Established / 40% Emerging Artists · Zero Back-to-Back Artist Repeats',
      },
      {
        stationId: hiphopId,
        title: 'Obsidian 808 Prime Rotation Block',
        hostName: 'Nyx Solaris & KODA 808',
        blockType: 'scheduled_show',
        scheduledStart: '2026-12-06T01:00:00Z',
        scheduledEnd: '2026-12-06T03:00:00Z',
        trackIds: JSON.stringify(sampleTrackIds),
        policySummary: 'Verified Indie Hip-Hop & Producer Showcase Spotlight',
      },
      {
        stationId: lofiId,
        title: 'Tokyo Midnight Reel-to-Reel Study Session',
        hostName: 'Sora Takahashi',
        blockType: 'ai_rotation',
        scheduledStart: '2026-12-06T04:00:00Z',
        scheduledEnd: '2026-12-06T07:00:00Z',
        trackIds: JSON.stringify(sampleTrackIds),
        policySummary: 'Smooth 75–86 BPM harmonic transitions for nocturnal focus',
      },
      {
        stationId: premieresId,
        title: 'Global Friday First-Play Premieres',
        hostName: 'Polo Energy Programming Desk',
        blockType: 'live_premiere',
        scheduledStart: '2026-12-06T19:00:00Z',
        scheduledEnd: '2026-12-06T21:00:00Z',
        trackIds: JSON.stringify(sampleTrackIds),
        policySummary: '100% First-Play Cleared Masters with Live Artist Commentary',
      },
    ]);
  }

  // 3. Seed Royalty Split Sheets for flagship tracks
  if ((splitCountRes[0]?.count ?? 0) === 0 && existingTracks.length > 0) {
    const splitRows = existingTracks.slice(0, 6).flatMap((tr) => {
      if (tr.producerName) {
        return [
          {
            trackId: tr.id,
            collaboratorName: tr.artistName,
            role: 'Primary Artist',
            splitPercent: 60,
            verified: true,
          },
          {
            trackId: tr.id,
            collaboratorName: tr.producerName,
            role: 'Producer',
            splitPercent: 40,
            verified: true,
          },
        ];
      }
      return [
        {
          trackId: tr.id,
          collaboratorName: tr.artistName,
          role: 'Primary Artist',
          splitPercent: 100,
          verified: true,
        },
      ];
    });
    if (splitRows.length > 0) {
      await db.insert(royaltySplits).values(splitRows);
    }
  }

  // 4. Seed Listener Track Comments & Reviews
  if ((commentCountRes[0]?.count ?? 0) === 0 && existingTracks.length > 0) {
    const reviewSeeds = [
      {
        trackId: existingTracks[0].id,
        userUid: 'seed-listener-1',
        authorName: 'Devon Alvarez',
        rating: 5,
        body: 'The low-end translation on studio monitors is razor clean. Instant favorite on rotation.',
      },
      {
        trackId: existingTracks[Math.min(1, existingTracks.length - 1)].id,
        userUid: 'seed-listener-2',
        authorName: 'Mina Park',
        rating: 5,
        body: 'Love seeing the full producer credits and AI synthesis disclosure transparently listed right on air.',
      },
      {
        trackId: existingTracks[Math.min(2, existingTracks.length - 1)].id,
        userUid: 'seed-listener-3',
        authorName: 'Lucas Meyer',
        rating: 4,
        body: 'Seamless harmonic transition coming out of the previous track on the station stream.',
      },
    ];
    await db.insert(trackComments).values(reviewSeeds);
  }

  // 5. Ensure AI Artist of the Month & Newly Emerged AI Artists flags are populated in SQL
  const allArtistsList = await db.select().from(artists).limit(30);
  if (allArtistsList.length > 0) {
    const hasMonth = allArtistsList.some((a) => a.artistOfTheMonth);
    if (!hasMonth) {
      const monthPick =
        allArtistsList.find((a) => a.name === 'Nyx Solaris') ||
        allArtistsList.find((a) => a.featured) ||
        allArtistsList[0];
      if (monthPick) {
        await db.execute(
          sql`UPDATE artists SET artist_of_the_month = true WHERE id = ${monthPick.id}`,
        );
      }
    }
    const hasEmerged = allArtistsList.some((a) => a.isNewlyEmerged);
    if (!hasEmerged) {
      const emergedPicks = allArtistsList
        .filter((a) => !a.artistOfTheWeek && a.name !== 'Nyx Solaris')
        .slice(0, 4);
      for (const artist of emergedPicks) {
        await db.execute(
          sql`UPDATE artists SET is_newly_emerged = true WHERE id = ${artist.id}`,
        );
      }
    }
  }

  // 6. Seed Front-Page Music Uploads (Audio + Visual Picture / YouTube Showcase)
  const fpCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(frontpageUploads);
  if ((fpCountRes[0]?.count ?? 0) === 0) {
    await db.insert(frontpageUploads).values([
      {
        title: 'Signal Horizon (Front-Page Live Master)',
        artistName: 'Kairo Vance',
        genre: 'Electronic / Melodic Techno',
        description:
          'Recorded straight from the Polo Energy Mastering Broadcast Studio console with live analog-neural synthesis.',
        audioUrl: null,
        visualType: 'image',
        coverImageUrl: ASSETS.heroStudio,
        youtubeUrl: null,
        youtubeVideoId: null,
        bpm: 126,
        submittedByEmail: 'POLO1ENERGY@GMAIL.COM',
        playsCount: 1842,
        featuredOnFrontPage: true,
      },
      {
        title: 'Obsidian Crown (Visual Broadcast Edition)',
        artistName: 'Nyx Solaris',
        genre: 'Hip-Hop / Trap',
        description:
          'Official AI Artist of the Month visual feature blending heavy 808 architecture with studio cinema.',
        audioUrl: null,
        visualType: 'image',
        coverImageUrl: ASSETS.hiphop,
        youtubeUrl: null,
        youtubeVideoId: null,
        bpm: 140,
        submittedByEmail: 'POLO1ENERGY@GMAIL.COM',
        playsCount: 2410,
        featuredOnFrontPage: true,
      },
    ]);
  }

  // 7. Seed Self-Taught Ollama AI Assistant Knowledge Base in PostgreSQL
  const knowledgeCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(assistantKnowledge);
  if ((knowledgeCountRes[0]?.count ?? 0) === 0) {
    await db.insert(assistantKnowledge).values([
      {
        topic: 'Platform Ownership & Copyright',
        questionPattern: 'who owns polo energy copyright operator',
        knowledgeText:
          'Polo Energy Publishing Group is the sole owner and operator of the Polo Energy AI Radio Platform website, broadcast architecture, and digital properties. Artists retain 100% ownership of their own uploaded masters and publishing.',
        source: 'seeded',
        confidenceScore: 100,
      },
      {
        topic: 'Gmail Form Routing',
        questionPattern: 'gmail email form submissions polo1energy',
        knowledgeText:
          'Every form submitted on Polo Energy AI Radio Platform—including Artist Applications, Music Submissions, Front-Page Music Uploads, Producer Collaborations, Legal Notices, and HelpHub Support—is saved to the PostgreSQL SQL database and routed via the integrated Gmail feature directly to POLO1ENERGY@GMAIL.COM (with user confirmation).',
        source: 'seeded',
        confidenceScore: 100,
      },
      {
        topic: 'Front Page Music Upload & Visual Box',
        questionPattern: 'upload music front page picture youtube video box',
        knowledgeText:
          'On the Home front page, use the Upload & Play on Front Page console to upload an audio file (MP3, WAV, OGG, M4A) or paste a direct audio URL. In the Visual Box, either load a cover picture (JPG/PNG/WebP) or paste a YouTube video link to embed and showcase it immediately on the front page.',
        source: 'seeded',
        confidenceScore: 98,
      },
      {
        topic: 'HelpHub Picture Guide',
        questionPattern: 'helphub picture images studio graphics explain',
        knowledgeText:
          'The HelpHub tab explains every visual and picture across Polo Energy AI Radio Platform: the Hero Mastering Studio Console, Electronic Prism Station Art, Hip-Hop Monolith Art, Lo-Fi Nocturne Studio, Artist Spotlight Portrait, Producer Modular Console, Live Audio Visualizer Deck, and Front-Page Visual/YouTube Upload Box.',
        source: 'seeded',
        confidenceScore: 98,
      },
      {
        topic: 'Server & SQL Database Setup',
        questionPattern: 'server setup postgres sql database deploy',
        knowledgeText:
          'Polo Energy runs on Node.js + Express (server.ts) + React Vite + PostgreSQL via Drizzle ORM. Set SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME, and PORT=3000 in .env, run npx drizzle-kit push --config=src/db/drizzle.config.ts, run npm run build, and launch with npm start.',
        source: 'seeded',
        confidenceScore: 98,
      },
      {
        topic: 'Playing Actual Artist Music',
        questionPattern: 'actual artist music playing mp3 wav audio stream icecast',
        knowledgeText:
          'To play real artist audio instead of fallback synthesis: (1) Upload MP3/WAV/OGG files directly in the Front-Page Uploader or Artist Portal—files are stored in /uploads/ and streamed natively through HTMLAudioElement + Web Audio AnalyserNode; or (2) host masters on Cloudflare R2/S3/GCS with CORS enabled (Access-Control-Allow-Origin: *) or connect an Icecast2/HLS mountpoint URL as the track audioUrl.',
        source: 'seeded',
        confidenceScore: 98,
      },
      {
        topic: 'Ollama Broadcasting Network Setup',
        questionPattern: 'ollama qwen3.5 broadcasting network setup',
        knowledgeText:
          'To operate the AI Radio Broadcasting Network on Ollama: install Ollama from ollama.com, run "ollama pull qwen3.5", start "ollama serve" (port 11434), set OLLAMA_BASE_URL and OLLAMA_MODEL=qwen3.5 in your server secrets/env (or tunnel via Cloudflare Tunnel/Caddy for remote hosting). Ollama then powers 24/7 AI DJ rotation scheduling, track submission analysis, listener mood discovery, and this self-learning AI Assistant.',
        source: 'seeded',
        confidenceScore: 100,
      },
    ]);
  }

  // 8. Clean up legacy "Artist of the Week" copy in seeded artists/community_posts
  await db.execute(
    sql`UPDATE artists SET bio = REPLACE(bio, 'Artist of the Week', 'Polo Energy Spotlight') WHERE bio LIKE '%Artist of the Week%'`,
  );
  await db.execute(
    sql`UPDATE community_posts SET body = REPLACE(body, 'Artist of the Week', 'Polo Energy Featured Artist') WHERE body LIKE '%Artist of the Week%'`,
  );

  // 9. Ensure flagship AI Top 40 has yellow High Energy highlight defaults on first migration
  await db.execute(
    sql`UPDATE stations SET accent_color = '#FACC15', bg_color = '#2B2105', listen_button_label = 'Listen Live', listen_button_color = '#FACC15', energy = 'HIGH ENERGY', tagline = COALESCE(tagline, 'High Energy Global Countdown · 24/7 Live') WHERE slug = 'ai-top-40' AND bg_color = '#0F1523'`,
  );

  // 10. Seed Global Site CMS Settings
  const cmsCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(siteSettings);
  if ((cmsCountRes[0]?.count ?? 0) === 0) {
    await db.insert(siteSettings).values({
      settingKey: 'global_cms',
      configJson: JSON.stringify(DEFAULT_SITE_CMS_CONFIG),
      updatedByEmail: 'system@poloenergy.radio',
    });
  }

  // 11. Seed Station Field Registry (all editable fields for every station template page)
  const regCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(stationFieldRegistry);
  if ((regCountRes[0]?.count ?? 0) === 0) {
    await db.insert(stationFieldRegistry).values([
      { fieldKey: 'name', label: 'Station Title', fieldType: 'text', sectionGroup: 'core', isCore: true, showOnHomepage: true, displayOrder: 1, defaultValue: 'AI Top 40' },
      { fieldKey: 'genre', label: 'Primary Genre', fieldType: 'text', sectionGroup: 'core', isCore: true, showOnHomepage: true, displayOrder: 2, defaultValue: 'Pop / Charts' },
      { fieldKey: 'energy', label: 'Energy Tag (e.g. HIGH ENERGY)', fieldType: 'select', sectionGroup: 'core', optionsJson: JSON.stringify(['HIGH ENERGY', 'High Energy', 'Peak', 'Mid-Tempo', 'Chill']), isCore: true, showOnHomepage: true, displayOrder: 3, defaultValue: 'HIGH ENERGY' },
      { fieldKey: 'listenersCount', label: 'How Many Are Live (Listeners)', fieldType: 'number', sectionGroup: 'core', isCore: true, showOnHomepage: true, displayOrder: 4, defaultValue: '18420' },
      { fieldKey: 'tagline', label: 'Station Tagline / Banner Subtext', fieldType: 'text', sectionGroup: 'core', isCore: true, showOnHomepage: true, displayOrder: 5, defaultValue: '24/7 Global Broadcast Stream' },
      { fieldKey: 'description', label: 'Station Description', fieldType: 'textarea', sectionGroup: 'core', isCore: true, showOnHomepage: true, displayOrder: 6, defaultValue: '' },
      { fieldKey: 'bgColor', label: 'Card Background Color', fieldType: 'color', sectionGroup: 'visual', isCore: true, showOnHomepage: true, displayOrder: 7, defaultValue: '#0F1523' },
      { fieldKey: 'accentColor', label: 'Highlight / Accent Color', fieldType: 'color', sectionGroup: 'visual', isCore: true, showOnHomepage: true, displayOrder: 8, defaultValue: '#FACC15' },
      { fieldKey: 'listenButtonLabel', label: 'Listen Button Label', fieldType: 'text', sectionGroup: 'visual', isCore: true, showOnHomepage: true, displayOrder: 9, defaultValue: 'Listen Live' },
      { fieldKey: 'listenButtonColor', label: 'Listen Button Color', fieldType: 'color', sectionGroup: 'visual', isCore: true, showOnHomepage: true, displayOrder: 10, defaultValue: '#FACC15' },
      { fieldKey: 'artworkUrl', label: 'Station Picture / Cover Artwork', fieldType: 'image', sectionGroup: 'visual', isCore: true, showOnHomepage: true, displayOrder: 11, defaultValue: '' },
      { fieldKey: 'region', label: 'Global / Region Option', fieldType: 'select', sectionGroup: 'global', optionsJson: JSON.stringify(['Global', 'North America', 'Europe', 'Asia-Pacific', 'Africa & Global', 'Latin America', 'Caribbean & Americas']), isCore: true, showOnHomepage: true, displayOrder: 12, defaultValue: 'Global' },
      { fieldKey: 'language', label: 'Broadcast Language', fieldType: 'text', sectionGroup: 'global', isCore: true, showOnHomepage: false, displayOrder: 13, defaultValue: 'Global / English' },
      { fieldKey: 'category', label: 'Channel Tier', fieldType: 'select', sectionGroup: 'global', optionsJson: JSON.stringify(['main', 'specialty']), isCore: true, showOnHomepage: false, displayOrder: 14, defaultValue: 'main' },
      { fieldKey: 'status', label: 'Broadcast Status', fieldType: 'select', sectionGroup: 'global', optionsJson: JSON.stringify(['live', 'scheduled', 'maintenance', 'disabled']), isCore: true, showOnHomepage: true, displayOrder: 15, defaultValue: 'live' },
      { fieldKey: 'featured', label: 'Feature on Homepage', fieldType: 'boolean', sectionGroup: 'global', isCore: true, showOnHomepage: true, displayOrder: 16, defaultValue: 'true' },
      { fieldKey: 'trending', label: 'Show in Trending Now', fieldType: 'boolean', sectionGroup: 'global', isCore: true, showOnHomepage: false, displayOrder: 17, defaultValue: 'false' },
      { fieldKey: 'submissionEligible', label: 'Open for Artist Submissions', fieldType: 'boolean', sectionGroup: 'global', isCore: true, showOnHomepage: false, displayOrder: 18, defaultValue: 'true' },
      { fieldKey: 'mood', label: 'Station Mood', fieldType: 'text', sectionGroup: 'audio', isCore: true, showOnHomepage: true, displayOrder: 19, defaultValue: 'Uplifting' },
      { fieldKey: 'era', label: 'Musical Era', fieldType: 'select', sectionGroup: 'audio', optionsJson: JSON.stringify(['2026 Current', 'Future Wave', 'Throwback', 'Timeless']), isCore: true, showOnHomepage: false, displayOrder: 20, defaultValue: '2026 Current' },
      { fieldKey: 'instrumentation', label: 'Instrumentation Profile', fieldType: 'text', sectionGroup: 'audio', isCore: true, showOnHomepage: false, displayOrder: 21, defaultValue: 'Hybrid AI Synthesis' },
      { fieldKey: 'programmingMode', label: 'Programming Mode', fieldType: 'select', sectionGroup: 'audio', optionsJson: JSON.stringify(['Continuous Rotation', 'Curated Programming', 'Trending Music', 'New Releases', 'Artist Spotlight', 'Producer Spotlight', 'Special Events', 'Scheduled Shows']), isCore: true, showOnHomepage: false, displayOrder: 22, defaultValue: 'Continuous Rotation' },
      { fieldKey: 'rotationRule', label: 'Rotation Policy Rule', fieldType: 'text', sectionGroup: 'audio', isCore: true, showOnHomepage: false, displayOrder: 23, defaultValue: '60% Established / 40% Emerging Artists · Max 1 repeat per 4 hours' },
      { fieldKey: 'bpmBase', label: 'Base Tempo (BPM)', fieldType: 'number', sectionGroup: 'audio', isCore: true, showOnHomepage: true, displayOrder: 24, defaultValue: '122' },
      { fieldKey: 'musicalKey', label: 'Musical Key', fieldType: 'text', sectionGroup: 'audio', isCore: true, showOnHomepage: false, displayOrder: 25, defaultValue: 'Fm' },
      { fieldKey: 'synthPreset', label: 'Audio Synth Preset', fieldType: 'select', sectionGroup: 'audio', optionsJson: JSON.stringify(['electronic', 'hiphop', 'lofi', 'pop', 'rock', 'afro', 'ambient']), isCore: true, showOnHomepage: false, displayOrder: 26, defaultValue: 'pop' },
    ]);
  }

  // 12. Seed Reusable Station Templates
  const tplCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(stationTemplates);
  if ((tplCountRes[0]?.count ?? 0) === 0) {
    await db.insert(stationTemplates).values([
      {
        name: 'AI Top 40 High Energy Yellow',
        description: 'Bold gold-yellow highlight deck with high-contrast Listen Live button and Global priority badge.',
        templateJson: JSON.stringify({
          bgColor: '#2B2105',
          accentColor: '#FACC15',
          listenButtonLabel: 'Listen Live',
          listenButtonColor: '#FACC15',
          energy: 'HIGH ENERGY',
          region: 'Global',
          programmingMode: 'Trending Music',
        }),
        createdByEmail: 'system@poloenergy.radio',
      },
      {
        name: 'Midnight Studio Cobalt',
        description: 'Signature Polo Energy deep slate broadcast console with electric blue accents.',
        templateJson: JSON.stringify({
          bgColor: '#0F1523',
          accentColor: '#3B82F6',
          listenButtonLabel: 'Tune Live',
          listenButtonColor: '#2563EB',
          energy: 'High Energy',
          region: 'Global',
          programmingMode: 'Continuous Rotation',
        }),
        createdByEmail: 'system@poloenergy.radio',
      },
      {
        name: 'Velvet After-Hours Violet',
        description: 'Warm nocturnal broadcast card designed for R&B, Lo-Fi, Chill, and Late Night stations.',
        templateJson: JSON.stringify({
          bgColor: '#161129',
          accentColor: '#A78BFA',
          listenButtonLabel: 'Stream Late Night',
          listenButtonColor: '#7C3AED',
          energy: 'Chill',
          region: 'Global',
          programmingMode: 'Curated Programming',
        }),
        createdByEmail: 'system@poloenergy.radio',
      },
    ]);
  }

  // 13. Seed Front-Page Promotional Area Items
  const promoCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(promotionalItems);
  if ((promoCountRes[0]?.count ?? 0) === 0) {
    await db.insert(promotionalItems).values([
      {
        title: 'AI Top 40 High Energy Takeover — Submit Your Next Single',
        subtitle: 'Polo Energy Global Broadcast Spotlight',
        body: 'Now accepting verified masters for our flagship yellow-tier AI Top 40 countdown. Upload directly with full royalty split protection and transparent airplay tracking.',
        contentType: 'image',
        badgeLabel: 'Featured Campaign',
        mediaImageUrl: ASSETS.heroStudio,
        ctaLabel: 'Submit Your Music',
        ctaUrl: 'portals:artist',
        bgColor: '#1F1A08',
        accentColor: '#FACC15',
        placement: 'frontpage_promo',
        displayOrder: 1,
        isActive: true,
        createdByEmail: 'POLO1ENERGY@GMAIL.COM',
      },
      {
        title: 'Signal Horizon — Spatial Audio Studio Drop',
        subtitle: 'Exclusive Front-Page Music Preview · Kairo Vance',
        body: 'Stream the official mastering-room broadcast preview directly from the promotional deck or explore the full studio interview.',
        contentType: 'music',
        badgeLabel: 'Music Promo',
        mediaImageUrl: ASSETS.electronic,
        audioUrl: null,
        ctaLabel: 'Open Artist Profile',
        ctaUrl: 'directory:artists',
        bgColor: '#0E1729',
        accentColor: '#3B82F6',
        placement: 'frontpage_promo',
        displayOrder: 2,
        isActive: true,
        createdByEmail: 'POLO1ENERGY@GMAIL.COM',
      },
      {
        title: 'Producer Beat Battle Championship — Open Registrations',
        subtitle: '64 Verified Beatmakers · Live on Producer Showcase',
        body: 'Compete live on air for 30-day flagship rotation, mastering grants, and featured placement across Polo Energy AI Radio Platform.',
        contentType: 'announcement',
        badgeLabel: 'Live Event',
        mediaImageUrl: ASSETS.producerConsole,
        ctaLabel: 'Register Producer Portfolio',
        ctaUrl: 'portals:producer',
        bgColor: '#131126',
        accentColor: '#A855F7',
        placement: 'frontpage_promo',
        displayOrder: 3,
      isActive: true,
      createdByEmail: 'POLO1ENERGY@GMAIL.COM',
    },
  ]);
  }

  await ensureStudioTablesSeeded();
}

