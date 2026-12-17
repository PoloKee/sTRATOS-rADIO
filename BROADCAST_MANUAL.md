# Polo Energy AI Radio & Television Network — Broadcast Studio Operations Manual

**Sole Owner & Operator:** Polo Energy Publishing Group (`POLO1ENERGY@GMAIL.COM`)

---

## 1. Architecture Overview
- **Frontend SPA (`React + TypeScript + Vite`)**:
  - **Broadcast Studio (`/src/views/BroadcastStudioView.tsx`)**: Dual Preview & Live Program canvas compositor, 15 OBS-style scene switcher + layer editor, 5 broadcast modes, Web Audio 5-bus DSP mixer & soundboard, MediaRecorder full-show/audio/video + 30s instant replay, WebRTC Guest Green Room manager, live chat moderation, polls, Countdown Show Builder, Drag-and-Drop Segment Designer, Media Library rights gate, Schedule/Rundown engine, Real-time Analytics CSV/JSON exporter, 14-Role RBAC Matrix, and strictly private Teleprompter + Ollama `qwen3.5` AI Executive Producer.
  - **Public Watch Live & Listen Only (`/src/views/WatchLiveView.tsx`)**: Real-time synchronized WebSocket broadcast theater (`ws/broadcast`), quality selector, CC captions, Picture-in-Picture, fullscreen, live reactions, chat, live polls, countdown chart voting, song requests, schedule viewer, and rights-cleared VOD archive.
  - **Remote Guest Green Room (`/?guestToken=...` -> `/src/views/GuestGreenRoomView.tsx`)**: Tokenized onboarding, hardware device preview, explicit broadcast/recording consent gate, backstage producer chat, and WebRTC signaling.
- **Backend Server (`Express + Drizzle ORM + PostgreSQL Cloud SQL + WebSocket Hub`)**:
  - `server.ts` mounts both Express APIs and `BroadcastWebSocketHub` (`/ws/broadcast`) on a unified HTTP server (port `3000`).
  - `src/server/studioRoutes.ts` enforces Firebase Authentication + PostgreSQL-backed 14-role capability matrix (`src/lib/studioRbac.ts`).

---

## 2. Five Live Broadcasting Modes
Operators can switch live without disconnecting online listeners or viewers:
1. **Audio-Only Radio (`audio_only`)**: Live mic, station music deck, jingles, soundboard, and album art. Camera is strictly locked disabled.
2. **Live Video Radio (`live_video`)**: Webcam / external USB camera feed over station music mix with real-time software background filters (Natural, Blur, Dimmed Booth, Polo Navy Grade).
3. **Television Show (`tv_show`)**: Full-screen OBS-style multi-layer television scenes, countdown graphics, lower thirds, tickers, picture-in-picture, and remote guest split screens.
4. **Faceless Visual Radio (`faceless`)**: Reactive Web Audio FFT spectrum visualizers, album artwork, countdown cards, animated banners, and optional **AI Virtual Presenter Avatar** (explicitly disclosed on screen).
5. **Automated Broadcasting (`automated`)**: Unattended scheduled programming and continuous rotation with backup failover slate.

---

## 3. Privacy, Hardware Permissions & Rights Gates
- **No Auto-Capture**: Webcam (`getUserMedia({ video })`), microphone (`getUserMedia({ audio })`), and screen share (`getDisplayMedia`) only start when explicitly clicked by the operator or guest.
- **Mandatory Go-Live Confirmation**: Clicking **GO LIVE** enters `preview` status and opens a Pre-Flight Confirmation modal before transmitting `live` (`ON AIR`).
- **Remote Guest Consent**: A guest cannot be promoted to `on_air` until `consentSigned = true` is recorded via `/api/guest/:token/consent`.
- **Media & VOD Clearance**: Unapproved media assets are blocked from automated playout cues; show recordings default to `isPublishedVod = false` until explicitly cleared for rights & published.
- **Private Studio AI & Teleprompter**: Host teleprompter text and Ollama `qwen3.5` AI Executive Producer scripts are strictly restricted to authenticated studio roles and never exposed to `/api/live/*`.

---

## 4. Automatic Failover Behavior
- If an active webcam disconnects mid-show (`MediaStreamTrack.onended`) or permissions fail, `BroadcastStudioView` immediately:
  1. Preserves uninterrupted live audio playback and WebSocket audience connections.
  2. Switches visual output to the station artwork + live reactive spectrum visualizer fallback.
  3. Logs a `BroadcastIncident` record in PostgreSQL and emits `failover:alert` to the Control Room.
- **Emergency Standby Override**: Available to authorized executives/engineers for immediate one-click switch to Emergency Standby graphics and safe automated backup programming.

---

## 5. Production Deployment & External Streaming (`RTMP / SRT / HLS / Ollama`)
1. **Configure Environment Variables**:
   - PostgreSQL SQL (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`)
   - Ollama (`OLLAMA_BASE_URL`, `OLLAMA_MODEL=qwen3.5`, optional `OLLAMA_API_KEY`)
2. **Database Schema Sync**:
   - `npx drizzle-kit push --config=src/db/drizzle.config.ts --force`
3. **Build & Run**:
   - `npm run build && npm start`
4. **External Ingest Configuration**:
   - Open **Broadcast Studio -> Analytics, Roles & Infra -> Infrastructure Settings** to set production `RTMP Ingest URL`, `SRT Ingest URL`, `HLS Output Base URL`, `FFmpeg Profile`, `S3 / R2 / GCS Bucket`, and `Ollama Base URL`.
