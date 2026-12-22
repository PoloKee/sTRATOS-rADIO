# Polo AI Radio — Live State (2026-12-22)

Live site: https://polo-ai-radio.polo1energy.workers.dev
Repository: PoloKee/sTRATOS-rADIO (live Cloudflare Worker edition is on the `ollama` branch)

## Current live state — verified 2026-12-22 ~11:31 AM EST

Checked live via `GET /api/bootstrap` on 2026-12-22 (page crawled 16:31 UTC):

- **39 broadcasting tracks**, all PoloEnergy, all with non-null `/uploads/<id>` `audioUrl`s.
  That is the original 3 real tracks below plus 36 additional PoloEnergy tracks
  uploaded later on Dec 22. A further upload batch that would bring the total to
  43 was **not yet reflected** in `/api/bootstrap` at check time — re-verify the
  count there before quoting 43.
- **46 stations** intact.
- **Admin:** `polo1energy@gmail.com` is **super_admin** (display name PoloEnergy)
  in D1 database `polo_ai_radio`.
- **Storage:** No R2 bucket (R2 is not enabled on the Cloudflare account; no
  R2/KV binding on the Worker). Audio is stored in D1 (`media` + `media_chunks`)
  and served from `/uploads/<id>`. MP3 files are intentionally **not** committed
  to this repository.

### Live DJ v2

- Live DJ v2 is in place with **chat**, **recording**, and **ducking**
  (music ducks under the DJ voice).
- **TURN is not configured.** Live DJ peer connections therefore have no TURN
  relay fallback; connections that cannot go direct (for example behind strict
  NAT/firewalls) may fail until a TURN server is configured. No TURN
  credentials are recorded here.

### Accounts / email

- **Forgot-password recovery** flow is in place.
- **Email sender wiring is present but not sending.** Outbound email (including
  recovery email) does not actually go out yet, so do not rely on emailed
  recovery links until the sender is fixed and a real send is verified. No
  email credentials or secrets are recorded here.

## Dec 22, 2026 fix — demo removed, real music broadcasting (history)

- **Demo removed:** 15 demo/test tracks, 8 seeded artists, and 2 demo front-page uploads deleted from D1 (plus related royalty splits / track comments). A local demo backup was kept outside this repo.
- **Real tracks broadcasting (first 3):** PoloEnergy artist inserted with three broadcasting tracks, also listed as front-page uploads:
  - "Mama Left the Light On" (281s, AI Gospel Radio) — `/uploads/a36e6330-52dd-47b1-bb80-68a0be18eb13`
  - "The Backup Plan" (405s, AI R&B Radio) — `/uploads/a7db7a15-593d-4c0e-a3d4-549bcc31ba0d`
  - "Still Standing" (268s, AI R&B Radio) — `/uploads/73fd5d31-96f6-4df6-98b7-598f7b91afc7`
- **Verification at that time (2026-12-22):** `GET /api/bootstrap` returned only the PoloEnergy artist, exactly the 3 tracks above (all `broadcasting`, non-null `audioUrl`), the same 3 front-page uploads, and 46 stations intact. All three `/uploads/...` URLs returned HTTP 200 `audio/mpeg` with full byte sizes matching the local encodes. Homepage returned HTTP 200. (Superseded by the 39-track verification above.)
- **Caveat — synth fallback:** The frontend still contains a synthesized-audio fallback for stations with no real track assigned. Removing that fallback requires editing the Worker/frontend source; it was not removed in the Dec 22 data fix. Demo producers/playlists/awards collections were left untouched.
- **No spending/DNS/secrets** were touched in this fix. No tokens or credentials are recorded here.

## Operating notes

- Sign in with the super_admin account, then use Admin Dashboard to manage artists, tracks, and front-page uploads.
- Front-page upload API requires sign-in (unauthenticated POST returns 401) despite the public-looking form.
- To add a song: upload the MP3 (stored in D1 media), create a broadcasting track with its `/uploads/<id>` audioUrl, assign it to station(s), then verify via `/api/bootstrap` that `audioUrl` is non-null and the track count moved.
- Known open items: email sender not sending (blocks emailed password recovery), TURN not configured for Live DJ.
- Future scale option: enable Cloudflare R2 and move audio storage there; not required for current playback.
