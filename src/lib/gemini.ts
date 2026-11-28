import { GoogleGenAI, Type } from '@google/genai';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface TrackAnalysisInput {
  title: string;
  artistName: string;
  genre: string;
  subgenre?: string;
  mood: string;
  bpm: number;
  description?: string;
  lyrics?: string;
  aiToolsUsed?: string;
  availableStations: { id: number; name: string; genre: string; mood: string }[];
  existingTitles: string[];
}

export async function analyzeTrackSubmission(input: TrackAnalysisInput) {
  const ai = getAiClient();
  const stationList = input.availableStations
    .map((s) => `[ID:${s.id}] ${s.name} (${s.genre} / ${s.mood})`)
    .join('\n');

  const prompt = `You are the transparent AI Programming Analyst for STRATOS RADIO, a global AI music broadcasting network.
Analyze this track submission fairly and objectively. Never grant promotional preference based on hidden factors.

Track Details:
- Title: ${input.title}
- Artist: ${input.artistName}
- Genre: ${input.genre}${input.subgenre ? ` / ${input.subgenre}` : ''}
- Mood: ${input.mood}
- BPM: ${input.bpm}
- AI Tools Declared: ${input.aiToolsUsed || 'Not specified'}
- Description: ${input.description || 'None provided'}
- Lyrics Excerpt: ${(input.lyrics || 'Instrumental / none provided').slice(0, 500)}

Existing catalog titles (check for potential duplicates):
${input.existingTitles.slice(0, 60).join(', ')}

Available STRATOS RADIO stations:
${stationList}

Return a structured JSON evaluation with:
- recommendedStationIds (up to 3 matching numeric station IDs from the list)
- primaryGenreNormalized (clean canonical genre name)
- energyLevel ('Chill' | 'Mid-Tempo' | 'High Energy' | 'Peak')
- rotationTier ('Emerging Discovery' | 'Standard Rotation' | 'Specialty Showcase' | 'Needs Review')
- potentialDuplicate (boolean)
- rightsReviewNote (short neutral compliance checklist note)
- transparentRationale (2 concise sentences explaining why these stations fit based strictly on genre, tempo, mood, and catalog balance).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendedStationIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
          primaryGenreNormalized: { type: Type.STRING },
          energyLevel: { type: Type.STRING },
          rotationTier: { type: Type.STRING },
          potentialDuplicate: { type: Type.BOOLEAN },
          rightsReviewNote: { type: Type.STRING },
          transparentRationale: { type: Type.STRING },
        },
        required: [
          'recommendedStationIds',
          'primaryGenreNormalized',
          'energyLevel',
          'rotationTier',
          'potentialDuplicate',
          'rightsReviewNote',
          'transparentRationale',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function generateStationSchedule(input: {
  stationName: string;
  genre: string;
  programmingMode: string;
  rotationRule: string;
  tracks: {
    id: number;
    title: string;
    artistName: string;
    bpm: number;
    mood: string;
    playsCount: number;
    isPremiere: boolean;
  }[];
}) {
  const ai = getAiClient();
  const trackLines = input.tracks
    .slice(0, 30)
    .map(
      (t) =>
        `ID:${t.id} | "${t.title}" by ${t.artistName} | ${t.bpm} BPM | ${t.mood} | Plays:${t.playsCount}${t.isPremiere ? ' | PREMIERE' : ''}`,
    )
    .join('\n');

  const prompt = `You are the STRATOS RADIO AI Programming Engine.
Build a fair, non-repetitive 6-slot broadcast block for station "${input.stationName}" (${input.genre}).
Programming Mode: ${input.programmingMode}
Rotation Policy: ${input.rotationRule}

Available broadcasting catalog tracks:
${trackLines}

Rules:
1. Never repeat an artist back-to-back.
2. Balance high-play established tracks with emerging lower-play tracks.
3. Smoothly sequence energy and BPM flow across the 6 slots.
4. Provide a transparent policy explanation.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          blockTitle: { type: Type.STRING },
          policySummary: { type: Type.STRING },
          emergingRatioPercent: { type: Type.INTEGER },
          slots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                slotTime: { type: Type.STRING },
                trackId: { type: Type.INTEGER },
                title: { type: Type.STRING },
                artistName: { type: Type.STRING },
                selectionReason: { type: Type.STRING },
              },
              required: [
                'slotTime',
                'trackId',
                'title',
                'artistName',
                'selectionReason',
              ],
            },
          },
        },
        required: ['blockTitle', 'policySummary', 'emergingRatioPercent', 'slots'],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function recommendDiscovery(input: {
  moodPrompt: string;
  stations: { id: number; name: string; genre: string; mood: string; description: string }[];
  tracks: { id: number; title: string; artistName: string; genre: string; mood: string }[];
}) {
  const ai = getAiClient();
  const prompt = `You are the STRATOS RADIO Discovery Curator.
A listener asks: "${input.moodPrompt}"

Available Stations:
${input.stations.slice(0, 46).map((s) => `[${s.id}] ${s.name} (${s.genre}, ${s.mood})`).join('\n')}

Available Tracks:
${input.tracks.slice(0, 35).map((t) => `[${t.id}] "${t.title}" by ${t.artistName} (${t.genre}, ${t.mood})`).join('\n')}

Recommend up to 3 station IDs and up to 5 track IDs from the lists above that genuinely match the listener's vibe, plus a concise curator note and playlist title.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          playlistTitle: { type: Type.STRING },
          curatorNote: { type: Type.STRING },
          stationIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
          trackIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
        },
        required: ['playlistTitle', 'curatorNote', 'stationIds', 'trackIds'],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}
