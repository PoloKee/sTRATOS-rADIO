# Polo AI Radio — Live State (2026-12-22)

Live site: https://polo-ai-radio.polo1energy.workers.dev
Repository: PoloKee/sTRATOS-rADIO (live Cloudflare Worker edition is on the `ollama` branch)

## Dec 22, 2026 fix — demo removed, real music broadcasting

- **Admin:** `polo1energy@gmail.com` promoted to **super_admin** (display name PoloEnergy) in D1 database `polo_ai_radio`.
- **Demo removed:** 15 demo/test tracks, 8 seeded artists, and 2 demo front-page uploads deleted from D1 (plus related royalty splits / track comments). A local demo backup was kept outside this repo.
- **Real tracks broadcasting (3):** PoloEnergy artist inserted with three broadcasting tracks, also listed as front-page uploads:
  - "Mama Left the Light On" (281s, AI Gospel Radio) — `/uploads/a36e6330-52dd-47b1-bb80-68a0be18eb13`
  - "The Backup Plan" (405s, AI R&B Radio) — `/uploads/a7db7a15-593d-4c0e-a3d4-549bcc31ba0d`
  - "Still Standing" (268s, AI R&B Radio) — `/uploads/73fd5d31-96f6-4df6-98b7-598f7b91afc7`
- **Storage:** No R2 bucket (R2 is not enabled on the Cloudflare account; no R2/KV binding on the Worker). Audio is stored in D1 (`media` + `media_chunks`) and served from `/uploads/<id>`. MP3 files are intentionally **not** committed to this repository.
- **Verification (2026-12-22):** `GET /api/bootstrap` returns only the PoloEnergy artist, exactly the 3 tracks above (all `broadcasting`, non-null `audioUrl`), the same 3 front-page uploads, and 46 stations intact. All three `/uploads/...` URLs returned HTTP 200 `audio/mpeg` with full byte sizes matching the local encodes. Homepage returned HTTP 200.
- **Caveat — synth fallback:** The frontend still contains a synthesized-audio fallback for stations with no real track assigned (only Gospel/R&B stations have real songs so far). Removing that fallback requires editing the Worker/frontend source; it was not removed in the Dec 22 data fix. Demo producers/playlists/awards collections were left untouched.
- **No spending/DNS/secrets** were touched in this fix. No tokens or credentials are recorded here.

## Operating notes

- Sign in with the super_admin account, then use Admin Dashboard to manage artists, tracks, and front-page uploads.
- Front-page upload API requires sign-in (unauthenticated POST returns 401) despite the public-looking form.
- To add a song: upload the MP3 (stored in D1 media), create a broadcasting track with its `/uploads/<id>` audioUrl, assign it to station(s), then verify via `/api/bootstrap` that `audioUrl` is non-null.
- Future scale option: enable Cloudflare R2 and move audio storage there; not required for current playback.
