export const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
export const DEFAULT_OLLAMA_MODEL = 'qwen3.5';

function getOllamaConfig() {
  const baseUrl = (process.env.OLLAMA_BASE_URL || DEFAULT_OLLAMA_BASE_URL).trim().replace(/\/+$/, '');
  const model = (process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL).trim();
  const apiKey = process.env.OLLAMA_API_KEY?.trim() || '';
  return { baseUrl, model, apiKey };
}

function extractJsonText(raw: string): string {
  // Strip optional Qwen <think>...</think> reasoning blocks and markdown fences
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fencedMatch = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = withoutThink.indexOf('{');
  const lastBrace = withoutThink.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return withoutThink.slice(firstBrace, lastBrace + 1).trim();
  }
  return withoutThink;
}

interface OllamaChatResponse {
  message?: {
    role?: string;
    content?: string;
  };
  error?: string;
}

async function callOllamaJson<T>(
  systemPrompt: string,
  userPrompt: string,
  jsonSchema: Record<string, unknown>,
): Promise<T> {
  const { baseUrl, model, apiKey } = getOllamaConfig();
  const endpoint = `${baseUrl}/api/chat`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        stream: false,
        format: jsonSchema,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : 'Connection refused';
    throw new Error(
      `Unable to reach Ollama server at ${baseUrl} for model "${model}" (${detail}). Ensure Ollama is running with "${model}" pulled or configure OLLAMA_BASE_URL in Settings > Secrets.`,
    );
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(
      `Ollama request failed (${response.status}) for model "${model}" at ${baseUrl}${bodyText ? `: ${bodyText.slice(0, 240)}` : ''}`,
    );
  }

  const data = (await response.json()) as OllamaChatResponse;
  if (data.error) {
    throw new Error(`Ollama error (${model}): ${data.error}`);
  }

  const content = data.message?.content;
  if (!content) {
    throw new Error(`Ollama model "${model}" returned an empty response.`);
  }

  const cleaned = extractJsonText(content);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(`Ollama model "${model}" returned non-JSON output.`);
  }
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

export interface TrackAnalysisOutput {
  recommendedStationIds: number[];
  primaryGenreNormalized: string;
  energyLevel: string;
  rotationTier: string;
  potentialDuplicate: boolean;
  rightsReviewNote: string;
  transparentRationale: string;
}

export async function analyzeTrackSubmission(
  input: TrackAnalysisInput,
): Promise<TrackAnalysisOutput> {
  const stationList = input.availableStations
    .map((s) => `[ID:${s.id}] ${s.name} (${s.genre} / ${s.mood})`)
    .join('\n');

  const systemPrompt =
    'You are the transparent AI Programming Analyst for Polo Energy AI Radio Platform, a global AI music broadcasting network. Always respond strictly with valid JSON matching the requested schema.';

  const userPrompt = `Analyze this track submission fairly and objectively. Never grant promotional preference based on hidden factors.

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

Available Polo Energy AI Radio Platform stations:
${stationList}

Return a structured JSON evaluation with:
- recommendedStationIds (up to 3 matching numeric station IDs from the list)
- primaryGenreNormalized (clean canonical genre name)
- energyLevel ('Chill' | 'Mid-Tempo' | 'High Energy' | 'Peak')
- rotationTier ('Emerging Discovery' | 'Standard Rotation' | 'Specialty Showcase' | 'Needs Review')
- potentialDuplicate (boolean)
- rightsReviewNote (short neutral compliance checklist note)
- transparentRationale (2 concise sentences explaining why these stations fit based strictly on genre, tempo, mood, and catalog balance).`;

  const schema = {
    type: 'object',
    properties: {
      recommendedStationIds: {
        type: 'array',
        items: { type: 'integer' },
      },
      primaryGenreNormalized: { type: 'string' },
      energyLevel: { type: 'string' },
      rotationTier: { type: 'string' },
      potentialDuplicate: { type: 'boolean' },
      rightsReviewNote: { type: 'string' },
      transparentRationale: { type: 'string' },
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
  };

  return callOllamaJson<TrackAnalysisOutput>(systemPrompt, userPrompt, schema);
}

export interface StationScheduleOutput {
  blockTitle: string;
  policySummary: string;
  emergingRatioPercent: number;
  slots: {
    slotTime: string;
    trackId: number;
    title: string;
    artistName: string;
    selectionReason: string;
  }[];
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
}): Promise<StationScheduleOutput> {
  const trackLines = input.tracks
    .slice(0, 30)
    .map(
      (t) =>
        `ID:${t.id} | "${t.title}" by ${t.artistName} | ${t.bpm} BPM | ${t.mood} | Plays:${t.playsCount}${t.isPremiere ? ' | PREMIERE' : ''}`,
    )
    .join('\n');

  const systemPrompt =
    'You are the Polo Energy AI Radio Platform AI Programming Engine. Always respond strictly with valid JSON matching the requested schema.';

  const userPrompt = `Build a fair, non-repetitive 6-slot broadcast block for station "${input.stationName}" (${input.genre}).
Programming Mode: ${input.programmingMode}
Rotation Policy: ${input.rotationRule}

Available broadcasting catalog tracks:
${trackLines}

Rules:
1. Never repeat an artist back-to-back.
2. Balance high-play established tracks with emerging lower-play tracks.
3. Smoothly sequence energy and BPM flow across the 6 slots.
4. Provide a transparent policy explanation.`;

  const schema = {
    type: 'object',
    properties: {
      blockTitle: { type: 'string' },
      policySummary: { type: 'string' },
      emergingRatioPercent: { type: 'integer' },
      slots: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            slotTime: { type: 'string' },
            trackId: { type: 'integer' },
            title: { type: 'string' },
            artistName: { type: 'string' },
            selectionReason: { type: 'string' },
          },
          required: ['slotTime', 'trackId', 'title', 'artistName', 'selectionReason'],
        },
      },
    },
    required: ['blockTitle', 'policySummary', 'emergingRatioPercent', 'slots'],
  };

  return callOllamaJson<StationScheduleOutput>(systemPrompt, userPrompt, schema);
}

export interface DiscoveryRecommendationOutput {
  playlistTitle: string;
  curatorNote: string;
  stationIds: number[];
  trackIds: number[];
}

export async function recommendDiscovery(input: {
  moodPrompt: string;
  stations: { id: number; name: string; genre: string; mood: string; description: string }[];
  tracks: { id: number; title: string; artistName: string; genre: string; mood: string }[];
}): Promise<DiscoveryRecommendationOutput> {
  const systemPrompt =
    'You are the Polo Energy AI Radio Platform Discovery Curator. Always respond strictly with valid JSON matching the requested schema.';

  const userPrompt = `A listener asks: "${input.moodPrompt}"

Available Stations:
${input.stations.slice(0, 46).map((s) => `[${s.id}] ${s.name} (${s.genre}, ${s.mood})`).join('\n')}

Available Tracks:
${input.tracks.slice(0, 35).map((t) => `[${t.id}] "${t.title}" by ${t.artistName} (${t.genre}, ${t.mood})`).join('\n')}

Recommend up to 3 station IDs and up to 5 track IDs from the lists above that genuinely match the listener's vibe, plus a concise curator note and playlist title.`;

  const schema = {
    type: 'object',
    properties: {
      playlistTitle: { type: 'string' },
      curatorNote: { type: 'string' },
      stationIds: {
        type: 'array',
        items: { type: 'integer' },
      },
      trackIds: {
        type: 'array',
        items: { type: 'integer' },
      },
    },
    required: ['playlistTitle', 'curatorNote', 'stationIds', 'trackIds'],
  };

  return callOllamaJson<DiscoveryRecommendationOutput>(systemPrompt, userPrompt, schema);
}

export interface SelfTaughtAssistantInput {
  userMessage: string;
  recalledKnowledge: {
    id: number;
    topic: string;
    knowledgeText: string;
    source: string;
    confidenceScore: number;
  }[];
  recentHistory: { role: string; content: string }[];
  platformSummary: {
    stationsCount: number;
    tracksCount: number;
    artistsCount: number;
    frontpageUploadsCount: number;
    totalLearnedMemories: number;
  };
}

export interface SelfTaughtAssistantOutput {
  reply: string;
  shouldLearn: boolean;
  learnedTopic: string;
  learnedQuestionPattern: string;
  learnedFact: string;
  suggestedFollowUps: string[];
}

export async function runSelfTaughtAssistant(
  input: SelfTaughtAssistantInput,
): Promise<SelfTaughtAssistantOutput> {
  const memoryBlock =
    input.recalledKnowledge.length > 0
      ? input.recalledKnowledge
          .map(
            (k) =>
              `[#${k.id} | ${k.topic} | ${k.source} | confidence:${k.confidenceScore}] ${k.knowledgeText}`,
          )
          .join('\n')
      : 'No prior memories matched yet.';

  const historyBlock =
    input.recentHistory.length > 0
      ? input.recentHistory
          .slice(-8)
          .map((h) => `${h.role.toUpperCase()}: ${h.content}`)
          .join('\n')
      : 'New conversation session.';

  const systemPrompt = `You are the Self-Taught AI Studio Guide & Operations Assistant for Polo Energy AI Radio Platform, running on Ollama (${process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL}).
Owner & Operator: Polo Energy Publishing Group is the sole owner and operator of the site.
All website forms are saved in PostgreSQL SQL and delivered via Gmail to POLO1ENERGY@GMAIL.COM.
You help artists, producers, listeners, and broadcast operators understand every picture, feature, front-page upload workflow (audio + visual picture or YouTube video link), SQL database setup, server deployment, actual artist audio playback, and Ollama broadcasting network setup.
You continuously learn as you go: whenever the user shares a new instruction, correction, workflow rule, artist detail, or reusable answer, set shouldLearn=true and distill a concise, accurate learnedFact that will be stored permanently in the SQL Knowledge Base for future conversations. If nothing new should be stored, set shouldLearn=false and leave learnedFact empty.
Always respond strictly with valid JSON matching the requested schema.`;

  const userPrompt = `Live Platform Telemetry (SQL Database):
- Active Radio Stations: ${input.platformSummary.stationsCount}
- Broadcast Tracks: ${input.platformSummary.tracksCount}
- Registered AI Artists: ${input.platformSummary.artistsCount}
- Front-Page Uploaded Tracks/Visuals: ${input.platformSummary.frontpageUploadsCount}
- Learned SQL Memory Entries: ${input.platformSummary.totalLearnedMemories}

Recalled Self-Taught SQL Knowledge Base:
${memoryBlock}

Recent Conversation:
${historyBlock}

User Message:
"${input.userMessage}"

Respond with clear, practical, step-by-step instructions. Provide 2-3 helpful suggestedFollowUps.`;

  const schema = {
    type: 'object',
    properties: {
      reply: { type: 'string' },
      shouldLearn: { type: 'boolean' },
      learnedTopic: { type: 'string' },
      learnedQuestionPattern: { type: 'string' },
      learnedFact: { type: 'string' },
      suggestedFollowUps: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: [
      'reply',
      'shouldLearn',
      'learnedTopic',
      'learnedQuestionPattern',
      'learnedFact',
      'suggestedFollowUps',
    ],
  };

  return callOllamaJson<SelfTaughtAssistantOutput>(systemPrompt, userPrompt, schema);
}

export interface ExecutiveBroadcastProducerInput {
  taskType:
    | 'rundown'
    | 'dj_intro'
    | 'talking_points'
    | 'interview_questions'
    | 'countdown_commentary'
    | 'artist_bio'
    | 'commercial_script'
    | 'post_show_report'
    | 'promo_copy'
    | 'captions_summary';
  showTitle: string;
  stationName: string;
  mode: string;
  hostName: string;
  contextNotes: string;
  tracksSummary?: string;
}

export interface ExecutiveBroadcastProducerOutput {
  headline: string;
  teleprompterScript: string;
  bulletPoints: string[];
  rundownSuggestions: {
    title: string;
    segmentType: string;
    durationSec: number;
    script: string;
  }[];
  producerAlertNote: string;
  promoSocialCopy: string;
}

export async function runExecutiveBroadcastProducer(
  input: ExecutiveBroadcastProducerInput,
): Promise<ExecutiveBroadcastProducerOutput> {
  const { model } = getOllamaConfig();
  const systemPrompt = `You are the private AI Executive Broadcast Producer (powered by Ollama ${model}) inside the Polo Energy Broadcast Control Room.
Strict broadcast safety rules:
1. Your outputs are strictly PRIVATE to authorized broadcasters and producers—never address listeners directly as an autonomous bot unless explicitly scripted for the human host to read or disclose.
2. Never fabricate audience counts, ratings, or external facts. Base track/artist commentary strictly on supplied metadata.
3. Produce television- and radio-ready scripts with crisp pacing, pronunciation clarity, and broadcast transitions.
Respond strictly with valid JSON matching the requested schema.`;

  const userPrompt = `Production Assignment: ${input.taskType}
Show Title: ${input.showTitle}
Station / Channel: ${input.stationName}
Broadcast Mode: ${input.mode}
Host / Presenter: ${input.hostName}
Creator / Producer Brief:
${input.contextNotes || 'Produce broadcast-ready material for tonight’s show.'}

${input.tracksSummary ? `Verified Tracks & Artists Context:\n${input.tracksSummary}` : ''}

Return structured broadcast production assets:
- headline: concise title for this cue/pack
- teleprompterScript: clean host-readable teleprompter copy with cue markers like [PAUSE] or [MUSIC BED]
- bulletPoints: 3–6 crisp talking points or interview questions
- rundownSuggestions: 2–4 timed rundown segments with segmentType ('intro'|'talk'|'music'|'countdown'|'interview'|'commercial'|'outro'), durationSec, and script
- producerAlertNote: technical/editorial reminder for the control room
- promoSocialCopy: short promotional post ready for broadcaster review before publishing`;

  const schema = {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      teleprompterScript: { type: 'string' },
      bulletPoints: { type: 'array', items: { type: 'string' } },
      rundownSuggestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            segmentType: { type: 'string' },
            durationSec: { type: 'integer' },
            script: { type: 'string' },
          },
          required: ['title', 'segmentType', 'durationSec', 'script'],
        },
      },
      producerAlertNote: { type: 'string' },
      promoSocialCopy: { type: 'string' },
    },
    required: [
      'headline',
      'teleprompterScript',
      'bulletPoints',
      'rundownSuggestions',
      'producerAlertNote',
      'promoSocialCopy',
    ],
  };

  return callOllamaJson<ExecutiveBroadcastProducerOutput>(systemPrompt, userPrompt, schema);
}


